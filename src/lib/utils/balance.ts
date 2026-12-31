import type { Wallet } from '#lib/types/budget.ts';
import { roundMoney } from './format';

/**
 * The wallet's balance without transactions dated later. The stored balance includes them;
 * `upcoming` holds their total by wallet ID.
 */
export function balanceAsOf(
	wallet: Pick<Wallet, 'id' | 'balance' | 'currency'>,
	upcoming: Record<string, number>
): number {
	// `|| 0` turns -0 into 0, which would be shown as "-$0.00"
	return roundMoney(wallet.balance - (upcoming[wallet.id] ?? 0), wallet.currency) || 0;
}

/**
 * Wallet update for a transaction whose amount goes from `from` to `to` (0 = no transaction, so
 * `walletChange(0, x)` adds one and `walletChange(x, 0)` deletes it).
 *
 * The `+` modifiers are only safe from concurrent saves inside a PocketBase batch, which reads and
 * writes in one database transaction. Send this together with the transaction change.
 *
 * Balance adjustments reconcile the wallet instead of funding it, so they leave total_funded alone.
 */
export function walletChange(
	from: number,
	to: number,
	isBalanceAdjustment = false
): { 'balance+': number; 'total_funded+'?: number } {
	const funded = isBalanceAdjustment ? 0 : Math.max(0, to) - Math.max(0, from);
	return { 'balance+': to - from, ...(funded !== 0 && { 'total_funded+': funded }) };
}
