import { describe, it, expect } from 'vitest';
import {
	getBudgetParts,
	getBudgetMonths,
	getCategoryBudgets,
	getEffectiveIncome,
	getPeriodTotals,
	rankExpenses,
	type WalletSummary
} from './budget';
import type { Wallet } from '#lib/types/budget.ts';

const wallet: Wallet = {
	id: 'w1',
	user: 'u1',
	name: 'Main',
	balance: 700,
	initial_balance: 0,
	total_funded: 1000,
	currency: 'USD',
	categories: [
		{ name: 'Food', percentage: 50, color: '#ff0000' },
		{ name: 'Fun', percentage: 50, color: '#00ff00' }
	],
	default_period: '',
	saved_periods: [],
	cycle_start_day: 1,
	budget_type: 'percentage',
	archived: false,
	carry_forward: false,
	opening_date: '',
	created: '2026-01-01 10:00:00.000Z',
	updated: '2026-01-01 10:00:00.000Z'
};

const emptySummary: WalletSummary = {
	income: 0,
	adjustments: 0,
	transfersIn: 0,
	transfersOut: 0,
	spendingByCategory: {},
	netAfterEnd: 0,
	budgetShiftByCategory: {},
	earmarkedIn: 0,
	earmarkedOut: 0,
	covers: [],
	firstTransactionDate: ''
};

const october = { startDate: '2026-10-01', endDate: '2026-10-31' };
const november = { startDate: '2026-11-01', endDate: '2026-11-30' };

describe('getEffectiveIncome', () => {
	it('uses period income minus transfers out', () => {
		const summary = { ...emptySummary, income: 900, transfersIn: 100, transfersOut: 200 };
		expect(getEffectiveIncome(wallet, summary, october)).toBe(800);
	});

	it('counts the starting balance only in the period the wallet opened in', () => {
		const w = {
			...wallet,
			balance: 500,
			initial_balance: 500,
			created: '2026-10-31 18:00:00.000Z'
		};
		expect(getEffectiveIncome(w, emptySummary, october)).toBe(500);
		expect(getEffectiveIncome(w, emptySummary, november)).toBe(0);
	});

	it('opens on the local opening date rather than the UTC creation date', () => {
		const w = {
			...wallet,
			balance: 500,
			opening_date: '2026-10-31',
			created: '2026-11-01 01:30:00.000Z'
		};
		expect(getEffectiveIncome(w, emptySummary, october)).toBe(500);
		expect(getEffectiveIncome(w, emptySummary, november)).toBe(0);
	});

	it('opens a backfilled wallet on its first transaction', () => {
		const w = { ...wallet, created: '2026-11-20 10:00:00.000Z' };
		const summary = { ...emptySummary, firstTransactionDate: '2026-10-05', netAfterEnd: 0 };
		expect(getEffectiveIncome(w, summary, october)).toBe(700);
		expect(getEffectiveIncome(w, { ...summary, income: 40 }, november)).toBe(40);
	});

	it('leaves the balance at all time even after a reset, without cover money', () => {
		// Funded 1000, spent 100, reset to zero, then 700 came in
		const summary = { ...emptySummary, income: 1700, spendingByCategory: { food: 100 } };
		expect(getEffectiveIncome(wallet, summary, {}) - 100).toBe(wallet.balance);
		expect(getEffectiveIncome(wallet, { ...summary, earmarkedIn: 50 }, {})).toBe(750);
	});

	it('shows debt and excess transfers as negative instead of hiding them', () => {
		const summary = { ...emptySummary, income: 100, transfersOut: 450 };
		expect(getEffectiveIncome(wallet, summary, october)).toBe(-350);
		const inDebt = { ...wallet, carry_forward: true, balance: -1300 };
		const spent = { ...emptySummary, income: 300, spendingByCategory: { food: 320 } };
		expect(getEffectiveIncome(inDebt, spent, october) - 320).toBe(-1300);
	});

	it('has nothing to carry forward before the wallet opened', () => {
		const w = { ...wallet, carry_forward: true };
		const range = { startDate: '2025-01-01', endDate: '2025-06-30' };
		expect(getEffectiveIncome(w, { ...emptySummary, netAfterEnd: 200 }, range)).toBe(0);
	});

	it('rebuilds the closing balance for carry forward, without cover money', () => {
		const w = { ...wallet, carry_forward: true };
		const summary = {
			...emptySummary,
			spendingByCategory: { food: 300 },
			netAfterEnd: -50,
			earmarkedIn: 100,
			earmarkedOut: 20
		};
		// 700 balance + 50 spent after the period − 100 cover in + 20 cover out + 300 spent
		expect(getEffectiveIncome(w, summary, october)).toBe(970);
	});
});

describe('getBudgetParts', () => {
	const total = (parts: { amount: number }[]) => parts.reduce((s, p) => s + p.amount, 0);

	it('separates income, transfers and carried money, and adds up to the money to budget', () => {
		const w = { ...wallet, carry_forward: true };
		const summary = {
			...emptySummary,
			income: 500,
			transfersIn: 50,
			transfersOut: 80,
			adjustments: -100,
			spendingByCategory: { food: 300 }
		};
		const parts = getBudgetParts(w, summary, october);
		expect(parts).toEqual([
			{ label: 'Income', amount: 500 },
			{ label: 'Transfers', amount: -30 },
			{ label: 'Balance resets', amount: -100 },
			{ label: 'Carried forward', amount: 630 }
		]);
		expect(total(parts)).toBe(getEffectiveIncome(w, summary, october));
	});

	it('counts the starting balance as income and shows resets at all time', () => {
		const w = { ...wallet, balance: 200, initial_balance: 1000 };
		expect(getBudgetParts(w, { ...emptySummary, adjustments: -800 }, {})).toEqual([
			{ label: 'Income', amount: 1000 },
			{ label: 'Balance resets', amount: -800 }
		]);
	});
});

describe('getPeriodTotals', () => {
	it('leaves the closing balance at all time, also with cover money', () => {
		// 700 balance after spending 300, of which 50 was covered by another wallet
		const summary = {
			...emptySummary,
			income: 950,
			spendingByCategory: { food: 300 },
			budgetShiftByCategory: { food: 50 },
			earmarkedIn: 50
		};
		expect(getPeriodTotals(wallet, summary, {})).toEqual({ toBudget: 1000, spent: 300, left: 700 });
		const parts = getBudgetParts(wallet, summary, {});
		expect(parts).toEqual([
			{ label: 'Income', amount: 950 },
			{ label: 'Covers from other wallets', amount: 50 }
		]);
		const remaining = getCategoryBudgets(wallet, summary, {}).reduce((s, b) => s + b.remaining, 0);
		expect(remaining).toBe(700);
	});

	it('counts only the period without carry forward, and goes negative when overspent', () => {
		const summary = { ...emptySummary, income: 200, spendingByCategory: { food: 260 } };
		expect(getPeriodTotals(wallet, summary, november)).toEqual({
			toBudget: 200,
			spent: 260,
			left: -60
		});
	});

	it('leaves exactly zero when everything is spent', () => {
		const w = { ...wallet, balance: 0 };
		const summary = { ...emptySummary, income: 0.3, spendingByCategory: { food: 0.1, fun: 0.2 } };
		expect(getPeriodTotals(w, summary, november).left).toBe(0);
	});
});

describe('getCategoryBudgets', () => {
	it('splits income by percentage and applies cover shifts', () => {
		const summary = {
			...emptySummary,
			income: 1000,
			spendingByCategory: { food: 650, fun: 100 },
			budgetShiftByCategory: { food: 150, fun: -150 }
		};
		const [food, fun] = getCategoryBudgets(wallet, summary, october);
		expect(food).toMatchObject({ name: 'Food', allocated: 650, spent: 650, remaining: 0 });
		expect(fun).toMatchObject({ name: 'Fun', allocated: 350, spent: 100, remaining: 250 });
	});

	it('multiplies fixed monthly limits by the months in the period', () => {
		const fixed: Wallet = {
			...wallet,
			budget_type: 'fixed',
			categories: [{ name: 'Rent', percentage: 0, fixedAmount: 1200, color: '#0000ff' }]
		};
		const summary = { ...emptySummary, spendingByCategory: { rent: 1300 } };
		expect(getCategoryBudgets(fixed, summary, october)[0].remaining).toBe(-100);
		const year = { startDate: '2026-01-01', endDate: '2026-12-31' };
		expect(getCategoryBudgets(fixed, summary, year)[0].allocated).toBe(14400);
	});
});

describe('getBudgetMonths', () => {
	const today = '2026-02-10';
	const w = { ...wallet, opening_date: '2024-11-20' };

	it.each([
		['a pay cycle', { startDate: '2025-12-15', endDate: '2026-01-14' }, 1],
		['part of a month', { startDate: '2025-12-28', endDate: '2025-12-28' }, 1],
		['three months', { startDate: '2025-12-01', endDate: '2026-02-28' }, 3],
		[
			'the opening year, from the opening month',
			{ startDate: '2024-01-01', endDate: '2024-12-31' },
			2
		],
		[
			'the opening month, before the opening day',
			{ startDate: '2024-11-01', endDate: '2024-11-10' },
			0
		],
		['before the wallet opened', { startDate: '2023-01-01', endDate: '2023-12-31' }, 0],
		['all time, to the end of this month', {}, 16]
	])('%s', (_, range, months) => {
		expect(getBudgetMonths(w, emptySummary, range, today)).toBe(months);
	});
});

describe('rankExpenses', () => {
	it('compares converted amounts and puts unknown currencies last', () => {
		const expenses = [
			{ amount: 5000, currency: 'JPY' },
			{ amount: 100, currency: 'USD' },
			{ amount: 9999, currency: 'XYZ' },
			{ amount: 95, currency: 'EUR' }
		];
		const ranked = rankExpenses(expenses, { USD: 1, EUR: 0.9, JPY: 150 });
		expect(ranked.map((e) => e.currency)).toEqual(['EUR', 'USD', 'JPY', 'XYZ']);
	});
});
