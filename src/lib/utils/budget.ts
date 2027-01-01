import type { Wallet } from '#lib/types/budget.ts';
import { countMonths, endOfMonth, isDateInRange, todayYmd, type DateRange } from './dateRange';
import { roundMoney } from './format';

/** A budget cover as seen from one wallet: money's budget moving into or out of one of its categories. */
export type CoverNote = {
	id: string;
	direction: 'in' | 'out';
	/** This wallet's category the cover moves budget into ('in') or out of ('out') */
	category: string;
	/** In this wallet's currency */
	amount: number;
	counterpartCategory: string;
	/** Empty for a same-wallet cover */
	counterpartWalletName: string;
};

export type WalletSummary = {
	/** Without transfers */
	income: number;
	/** Net of balance resets */
	adjustments: number;
	/** Transfers, not counting cover money */
	transfersIn: number;
	transfersOut: number;
	spendingByCategory: Record<string, number>;
	/** Net of transactions dated after the period, to rebuild the period's closing balance */
	netAfterEnd: number;
	/** Budget moved into (+) or out of (−) each category by covers, keyed by lowercased name */
	budgetShiftByCategory: Record<string, number>;
	/** Cover transfer money received / sent; budgeted to one category instead of counted as income */
	earmarkedIn: number;
	earmarkedOut: number;
	covers: CoverNote[];
	/** The wallet's earliest transaction in any period, or '' */
	firstTransactionDate: string;
};

export type CategoryBudget = {
	name: string;
	color: string;
	allocated: number;
	spent: number;
	remaining: number;
};

/** Smallest overage worth prompting about (avoids floating-point noise) */
export const OVERAGE_EPSILON = 0.005;

/** When the wallet starts: its opening date, or its earliest transaction if history was added before that. */
export function getOpeningDate(
	wallet: Pick<Wallet, 'opening_date' | 'created'>,
	firstTransactionDate: string
): string {
	const opened = wallet.opening_date || wallet.created.slice(0, 10);
	return firstTransactionDate && firstTransactionDate < opened ? firstTransactionDate : opened;
}

/** Whether a period's money is all the wallet had by then: carried forward, or opened in the period */
export function holdsWholeBalance(
	wallet: Wallet,
	summary: WalletSummary,
	range: DateRange
): boolean {
	const opened = getOpeningDate(wallet, summary.firstTransactionDate);
	if (range.endDate && range.endDate < opened) return false;
	return wallet.carry_forward || isDateInRange(range, opened);
}

function getTotalSpent(summary: WalletSummary): number {
	return Object.values(summary.spendingByCategory).reduce((s, v) => s + v, 0);
}

/**
 * Money to split across a percentage wallet's categories in a period; negative when the
 * wallet is in debt or more was transferred out than came in. An empty range means all time.
 */
export function getEffectiveIncome(
	wallet: Wallet,
	summary: WalletSummary,
	range: DateRange
): number {
	const opened = getOpeningDate(wallet, summary.firstTransactionDate);
	if (range.endDate && range.endDate < opened) return 0;

	// All of the wallet's money so far: its closing balance before spending, minus cover money
	if (holdsWholeBalance(wallet, summary, range)) {
		return (
			wallet.balance -
			summary.netAfterEnd -
			summary.earmarkedIn +
			summary.earmarkedOut +
			getTotalSpent(summary)
		);
	}
	return summary.income + summary.transfersIn - summary.transfersOut;
}

/**
 * A percentage wallet's totals for a period: `toBudget` (shown as Total budget) − `spent` = `left`
 * (shown as Available). Cover money counts here, so `left` is what the categories have left
 * together. It is also the wallet's closing balance when the period holds all of its money (see
 * holdsWholeBalance).
 */
export function getPeriodTotals(
	wallet: Wallet,
	summary: WalletSummary,
	range: DateRange
): { toBudget: number; spent: number; left: number } {
	const toBudget =
		getEffectiveIncome(wallet, summary, range) + summary.earmarkedIn - summary.earmarkedOut;
	const spent = getTotalSpent(summary);
	// `|| 0` turns -0 into 0, which would be shown as "-$0.00"
	return { toBudget, spent, left: roundMoney(toBudget - spent, wallet.currency) || 0 };
}

/** What `toBudget` is made of. `Income` is the same figure Reports shows for the wallet. */
export function getBudgetParts(
	wallet: Wallet,
	summary: WalletSummary,
	range: DateRange
): { label: string; amount: number }[] {
	const openedInRange = isDateInRange(range, getOpeningDate(wallet, summary.firstTransactionDate));
	const income = summary.income + (openedInRange ? wallet.initial_balance : 0);
	const transfers = summary.transfersIn - summary.transfersOut;
	// Resets only change what there is to budget when the period holds all of the wallet's money
	const resets = wallet.carry_forward || openedInRange ? summary.adjustments : 0;
	const covers = summary.earmarkedIn - summary.earmarkedOut;
	const rest = getEffectiveIncome(wallet, summary, range) - income - transfers - resets;
	return [
		{ label: 'Income', amount: income },
		{ label: 'Transfers', amount: transfers },
		{
			label: covers < 0 ? 'Covers for other wallets' : 'Covers from other wallets',
			amount: covers
		},
		{ label: 'Balance resets', amount: resets },
		// Nothing comes before the opening date, except cover money left by a deleted wallet
		{ label: openedInRange ? 'Other' : 'Carried forward', amount: rest }
	].filter((part) => Math.abs(part.amount) >= OVERAGE_EPSILON);
}

/**
 * How many monthly limits a fixed wallet's budget covers in a period. Months before the wallet
 * opened don't count, and an open-ended range runs to the end of the current month.
 */
export function getBudgetMonths(
	wallet: Wallet,
	summary: WalletSummary,
	range: DateRange,
	today = todayYmd()
): number {
	const opened = getOpeningDate(wallet, summary.firstTransactionDate);
	if (range.endDate && range.endDate < opened) return 0;
	const openingMonth = opened.slice(0, 8) + '01';
	const start = range.startDate && range.startDate > openingMonth ? range.startDate : openingMonth;
	return countMonths(start, range.endDate ?? endOfMonth(today));
}

/** Allocated, spent and remaining per category, including budget moved by covers. */
export function getCategoryBudgets(
	wallet: Wallet,
	summary: WalletSummary,
	range: DateRange,
	today = todayYmd()
): CategoryBudget[] {
	const income = getEffectiveIncome(wallet, summary, range);
	const months = getBudgetMonths(wallet, summary, range, today);
	return wallet.categories.map((c) => {
		const key = c.name.toLowerCase();
		const base =
			wallet.budget_type === 'fixed'
				? (c.fixedAmount ?? 0) * months
				: (income * c.percentage) / 100;
		const allocated = base + (summary.budgetShiftByCategory[key] ?? 0);
		const spent = summary.spendingByCategory[key] ?? 0;
		return { name: c.name, color: c.color, allocated, spent, remaining: allocated - spent };
	});
}

/**
 * Largest expenses first, compared in the currency `rates` is based on (units per base unit).
 * Expenses without a rate can't be compared, so they come last.
 */
export function rankExpenses<T extends { amount: number; currency: string }>(
	expenses: T[],
	rates: Record<string, number>
): T[] {
	const converted = (e: T) => (rates[e.currency] ? e.amount / rates[e.currency] : 0);
	return [...expenses].sort((a, b) => converted(b) - converted(a) || b.amount - a.amount);
}
