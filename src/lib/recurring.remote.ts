import { z } from 'zod';
import { query, command } from '$app/server';
import { getPb } from '#lib/server/db.ts';
import { ifUnchanged } from '#lib/server/transactionQueries.ts';
import { RecurringScheduleSchema } from '#lib/schemas/budget.ts';
import { roundMoney } from '#lib/utils/format.ts';

export const getRecurringSchedules = query(async () => {
	const records = await getPb().collection('recurring_schedules').getFullList({
		sort: 'wallet,active,recur_day',
		expand: 'wallet',
		requestKey: null
	});

	return records.map((r) => {
		const schedule = RecurringScheduleSchema.parse(r);
		const w = r.expand?.['wallet'] as Record<string, unknown> | undefined;
		const cats = Array.isArray(w?.categories)
			? (w.categories as { name: string; color: string }[])
			: [];
		const catColor = cats.find((c) => c.name.toLowerCase() === schedule.category.toLowerCase())?.color ?? null;
		return {
			...schedule,
			walletName: String(w?.name ?? ''),
			currency: String(w?.currency ?? 'USD'),
			categoryColor: catColor
		};
	});
});

export const updateRecurringSchedule = command(
	z.object({
		id: z.string().min(1),
		recur_day: z.number().int().min(1).max(28).optional(),
		amount: z.number().gt(0).optional(),
		active: z.boolean().optional()
	}),
	async (input) => {
		const pb = getPb();
		const record = await pb
			.collection('recurring_schedules')
			.getOne(input.id, { expand: 'wallet', requestKey: null });
		const existing = RecurringScheduleSchema.parse(record);

		const patch: Record<string, unknown> = {};
		if (input.recur_day !== undefined) {
			patch.recur_day = input.recur_day;
			// Same month, new day. Older schedules have no next_date until the cron hook sets it.
			if (existing.next_date) {
				patch.next_date = existing.next_date.slice(0, 8) + String(input.recur_day).padStart(2, '0');
			}
		}
		if (input.active !== undefined) patch.active = input.active;
		if (input.amount !== undefined) {
			// Preserve sign (expense stays negative, income stays positive)
			const amount = roundMoney(input.amount, record.expand?.wallet.currency);
			if (amount === 0) throw new Error('Amount is too small for this currency');
			patch.amount = existing.amount < 0 ? -amount : amount;
		}

		// The cron hook may move next_date on at the same time
		const batch = pb.createBatch();
		batch
			.collection('recurring_schedules')
			.update(input.id, patch, ifUnchanged({ next_date: existing.next_date }));
		await batch.send({ requestKey: null });
		getRecurringSchedules().refresh();
	}
);

export const removeRecurringSchedule = command(
	z.object({ id: z.string().min(1) }),
	async ({ id }) => {
		const pb = getPb();

		// Clear recurring flag on all linked transactions before deleting
		const linked = await pb.collection('transactions').getFullList({
			filter: pb.filter('recurring_source_id = {:id}', { id }),
			requestKey: null
		});
		for (const tx of linked) {
			await pb.collection('transactions').update(tx.id, {
				recurring: false,
				recurring_source_id: ''
			}, { requestKey: null });
		}

		await pb.collection('recurring_schedules').delete(id, { requestKey: null });
		getRecurringSchedules().refresh();
	}
);
