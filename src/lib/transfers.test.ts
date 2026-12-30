import { describe, it, expect } from 'vitest';
import { TransferFormSchema, UpdateTransactionInputSchema, TransactionSchema } from './schemas/budget';
import { balanceAsOf, walletChange } from './utils/balance';

// ── TransferFormSchema ─────────────────────────────────────────────────────

describe('TransferFormSchema', () => {
	it('accepts valid transfer input', () => {
		const result = TransferFormSchema.safeParse({
			sourceWalletId: 'wallet_a',
			destWalletId: 'wallet_b',
			amount: 100,
			date: '2026-03-24'
		});
		expect(result.success).toBe(true);
	});

	it('rejects amount of zero', () => {
		const result = TransferFormSchema.safeParse({
			sourceWalletId: 'wallet_a',
			destWalletId: 'wallet_b',
			amount: 0,
			date: '2026-03-24'
		});
		expect(result.success).toBe(false);
		expect(result.error?.issues[0].message).toContain('greater than 0');
	});

	it('rejects negative amount', () => {
		const result = TransferFormSchema.safeParse({
			sourceWalletId: 'wallet_a',
			destWalletId: 'wallet_b',
			amount: -50,
			date: '2026-03-24'
		});
		expect(result.success).toBe(false);
	});

	it('rejects invalid date', () => {
		const result = TransferFormSchema.safeParse({
			sourceWalletId: 'wallet_a',
			destWalletId: 'wallet_b',
			amount: 100,
			date: 'not-a-date'
		});
		expect(result.success).toBe(false);
		expect(result.error?.issues[0].message).toContain('Invalid date');
	});

	it('rejects empty sourceWalletId', () => {
		const result = TransferFormSchema.safeParse({
			sourceWalletId: '',
			destWalletId: 'wallet_b',
			amount: 100,
			date: '2026-03-24'
		});
		expect(result.success).toBe(false);
		expect(result.error?.issues[0].message).toContain('Source wallet required');
	});

	it('accepts optional description', () => {
		const withDesc = TransferFormSchema.safeParse({
			sourceWalletId: 'a',
			destWalletId: 'b',
			amount: 50,
			description: 'Moving savings',
			date: '2026-01-01'
		});
		expect(withDesc.success).toBe(true);

		const withoutDesc = TransferFormSchema.safeParse({
			sourceWalletId: 'a',
			destWalletId: 'b',
			amount: 50,
			date: '2026-01-01'
		});
		expect(withoutDesc.success).toBe(true);
	});
});

// ── UpdateTransactionInputSchema ───────────────────────────────────────────

describe('UpdateTransactionInputSchema', () => {
	const base = {
		id: 'tx1',
		walletId: 'w1',
		isExpense: true,
		category: 'Food',
		amount: 50,
		date: '2026-03-24'
	};

	it('accepts valid expense update', () => {
		expect(UpdateTransactionInputSchema.safeParse(base).success).toBe(true);
	});

	it('accepts valid income update', () => {
		const result = UpdateTransactionInputSchema.safeParse({
			...base,
			isExpense: false,
			incomeSource: 'Salary'
		});
		expect(result.success).toBe(true);
	});

	it('rejects zero amount', () => {
		const result = UpdateTransactionInputSchema.safeParse({ ...base, amount: 0 });
		expect(result.success).toBe(false);
		expect(result.error?.issues[0].message).toContain('greater than 0');
	});

	it('rejects invalid date', () => {
		const result = UpdateTransactionInputSchema.safeParse({ ...base, date: 'bad' });
		expect(result.success).toBe(false);
	});
});

// ── TransactionSchema – transfer_id field ─────────────────────────────────

describe('TransactionSchema transfer_id', () => {
	const base = {
		id: 'tx1',
		wallet: 'w1',
		category: 'Food',
		amount: -50,
		description: 'Groceries',
		date: '2026-03-24',
		receipt: '',
		recurring: false,
		recur_day: 0,
		recurring_source_id: '',
		created: '2026-03-24T00:00:00Z'
	};

	it('defaults transfer_id to empty string when absent', () => {
		const tx = TransactionSchema.parse(base);
		expect(tx.transfer_id).toBe('');
	});

	it('parses a transfer_id when present', () => {
		const tx = TransactionSchema.parse({ ...base, transfer_id: 'uuid-abc-123' });
		expect(tx.transfer_id).toBe('uuid-abc-123');
	});

	it('defaults balance_adjustment to false and parses true when present', () => {
		expect(TransactionSchema.parse(base).balance_adjustment).toBe(false);
		expect(
			TransactionSchema.parse({ ...base, balance_adjustment: true }).balance_adjustment
		).toBe(true);
	});
});

// ── walletChange ───────────────────────────────────────────────────────────

describe('balanceAsOf', () => {
	const wallet = { id: 'w1', balance: 0.3, currency: 'USD' };

	it('takes out only this wallet’s later transactions', () => {
		expect(balanceAsOf(wallet, { w1: -100, w2: 5 })).toBe(100.3);
		expect(balanceAsOf(wallet, {})).toBe(0.3);
	});

	it('is exactly zero, never −0, when float noise is left', () => {
		expect(balanceAsOf(wallet, { w1: 0.1 + 0.2 })).toBe(0);
	});
});

describe('walletChange', () => {
	it.each([
		['adds an expense', 0, -50, { 'balance+': -50 }],
		['adds income', 0, 200, { 'balance+': 200, 'total_funded+': 200 }],
		['edits an expense', -50, -80, { 'balance+': -30 }],
		['edits income', 200, 300, { 'balance+': 100, 'total_funded+': 100 }],
		['turns income into an expense', 200, -50, { 'balance+': -250, 'total_funded+': -200 }],
		['turns an expense into income', -50, 100, { 'balance+': 150, 'total_funded+': 100 }],
		['deletes income', 25, 0, { 'balance+': -25, 'total_funded+': -25 }]
	])('%s', (_, from, to, expected) => {
		expect(walletChange(from, to)).toEqual(expected);
	});

	it('leaves total funded alone for balance adjustments', () => {
		expect(walletChange(25, 0, true)).toEqual({ 'balance+': -25 });
		expect(walletChange(0, 150, true)).toEqual({ 'balance+': 150 });
	});
});
