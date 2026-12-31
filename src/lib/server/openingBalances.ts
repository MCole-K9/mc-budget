import type PocketBase from 'pocketbase';
import type { RecordModel } from 'pocketbase';
import { getOpeningDate } from '#lib/utils/budget.ts';
import { isDateInRange, type DateRange } from '#lib/utils/dateRange.ts';

/** Date of the wallet's earliest transaction, or '' when it has none. */
export async function getFirstTransactionDate(pb: PocketBase, walletId: string): Promise<string> {
	const { items } = await pb.collection('transactions').getList(1, 1, {
		filter: pb.filter('wallet = {:walletId}', { walletId }),
		sort: 'date',
		fields: 'date',
		skipTotal: true,
		requestKey: null
	});
	return items.length > 0 ? String(items[0].date).slice(0, 10) : '';
}

const toOpening = (w: RecordModel) => ({
	opening_date: String(w.opening_date ?? ''),
	created: String(w.created)
});

/** Starting balances of the user's wallets (or just `walletId`) that opened inside the range. */
export async function getOpeningBalances(
	pb: PocketBase,
	{ walletId, ...range }: DateRange & { walletId?: string }
): Promise<{ currency: string; amount: number; date: string }[]> {
	const wallets = await pb.collection('wallets').getFullList({
		filter: walletId ? pb.filter('id = {:walletId}', { walletId }) : undefined,
		fields: 'id,currency,initial_balance,opening_date,created',
		requestKey: null
	});
	const openings = await Promise.all(
		wallets
			.filter((w) => w.initial_balance)
			// Opened before the range: its first transaction can only make that earlier
			.filter((w) => !range.startDate || getOpeningDate(toOpening(w), '') >= range.startDate)
			.map(async (w) => ({
				currency: String(w.currency),
				amount: Number(w.initial_balance),
				date: getOpeningDate(toOpening(w), await getFirstTransactionDate(pb, w.id))
			}))
	);
	return openings.filter((o) => isDateInRange(range, o.date));
}
