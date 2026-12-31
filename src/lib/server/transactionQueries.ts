import type PocketBase from 'pocketbase';
import type { DateRange } from '#lib/utils/dateRange.ts';

/** Filter for records dated in the range. Empty matches everything. */
export function dateFilter(pb: PocketBase, { startDate, endDate }: DateRange): string {
	return [
		startDate && pb.filter('date >= {:startDate}', { startDate }),
		endDate && pb.filter('date <= {:end}', { end: endOfDay(endDate) })
	]
		.filter(Boolean)
		.join(' && ');
}

/** Filter for transactions dated in the range, in one wallet or in all of them. */
export function transactionFilter(
	pb: PocketBase,
	{ walletId, ...range }: DateRange & { walletId?: string }
): string {
	return [walletId && pb.filter('wallet = {:walletId}', { walletId }), dateFilter(pb, range)]
		.filter(Boolean)
		.join(' && ');
}

/** Sum of the transactions dated after `ymd`, by wallet ID. */
export async function getTotalsAfter(
	pb: PocketBase,
	ymd: string,
	walletId?: string
): Promise<Record<string, number>> {
	const after = pb.filter('date > {:end}', { end: endOfDay(ymd) });
	const records = await pb.collection('transactions').getFullList({
		filter: walletId ? `${transactionFilter(pb, { walletId })} && ${after}` : after,
		fields: 'wallet,amount',
		requestKey: null
	});
	const totals: Record<string, number> = {};
	for (const r of records) totals[r.wallet] = (totals[r.wallet] ?? 0) + (Number(r.amount) || 0);
	return totals;
}

/**
 * Request option that makes a write fail if any of these fields has changed since it was read
 * (see pb_hooks/if_unchanged.js). Only reliable inside a batch, which is one database transaction.
 */
export function ifUnchanged(fields: Record<string, string | number>) {
	return { headers: { 'X-If-Unchanged': JSON.stringify(fields) } };
}

function endOfDay(ymd: string): string {
	return `${ymd} 23:59:59.999Z`;
}
