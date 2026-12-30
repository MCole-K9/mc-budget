import { z } from 'zod';
import { query, command } from '$app/server';
import { getPb } from '$lib/server/db';
import { CreateWalletInputSchema, WalletSchema, TransactionSchema, UpdateWalletPrefsInputSchema } from '$lib/schemas/budget';
import { getTotalsAfter, ifUnchanged, transactionFilter } from '$lib/server/transactionQueries';
import { roundMoney } from '$lib/utils/format';
import { validateCategories } from '$lib/validation/budget';

export const getWallets = query(async () => {
	const records = await getPb().collection('wallets').getFullList({
		filter: 'archived = false || archived = null',
		sort: '-created',
		requestKey: null
	});
	return records.map((r) => WalletSchema.parse(r));
});

export const getArchivedWallets = query(async () => {
	const records = await getPb().collection('wallets').getFullList({
		filter: 'archived = true',
		sort: '-created',
		requestKey: null
	});
	return records.map((r) => WalletSchema.parse(r));
});

/** Total of the transactions dated after `today` (the client's local date), by wallet ID. */
export const getUpcomingTotals = query(
	z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
	(today) => getTotalsAfter(getPb(), today)
);

export const getWallet = query(z.string(), async (id) => {
	const record = await getPb().collection('wallets').getOne(id, { requestKey: null });
	return WalletSchema.parse(record);
});

export const createWallet = command(CreateWalletInputSchema, async (input) => {
	const pb = getPb();
	const user = pb.authStore.record;
	if (!user) throw new Error('User must be authenticated to create a wallet');

	// Same rules as the client: totals/amounts per budget_type, and no duplicate names
	const validation = validateCategories(input.categories, input.budget_type);
	if (!validation.valid) throw new Error(validation.errors[0]);

	const balance = roundMoney(input.balance, input.currency);
	const record = await pb.collection('wallets').create({
		user: user.id,
		name: input.name.trim(),
		balance,
		initial_balance: balance,
		total_funded: balance,
		currency: input.currency,
		budget_type: input.budget_type,
		categories: input.categories,
		opening_date: input.opening_date,
		// With a single 100% category the budget is simply the money left in the wallet
		carry_forward:
			input.budget_type === 'percentage' && input.categories.length === 1
	});

	getWallets().refresh();
	return WalletSchema.parse(record);
});

export const archiveWallet = command(z.string(), async (id) => {
	await getPb().collection('wallets').update(id, { archived: true });
	// getWallets().refresh();
	// getArchivedWallets().refresh();
	return { success: true };
});

export const unarchiveWallet = command(z.string(), async (id) => {
	await getPb().collection('wallets').update(id, { archived: false });
	// getWallets().refresh();
	// getArchivedWallets().refresh();
	getWallet(id).refresh();
	return { success: true };
});

export const deleteWallet = command(z.string(), async (id) => {
	await getPb().collection('wallets').delete(id);
	// getWallets().refresh();
	// getArchivedWallets().refresh();
	return { success: true };
});

export const updateWalletBalance = command(
	z.object({ id: z.string(), balance: z.number().min(0, 'Balance cannot be negative') }),
	async ({ id, balance }) => {
		const record = await getPb().collection('wallets').update(id, { balance });
		return WalletSchema.parse(record);
	}
);

export const updateWalletPrefs = command(UpdateWalletPrefsInputSchema, async ({ id, default_period, saved_periods, cycle_start_day, carry_forward }) => {
	const record = await getPb().collection('wallets').update(id, {
		...(default_period !== undefined && { default_period }),
		...(saved_periods !== undefined && { saved_periods }),
		...(cycle_start_day !== undefined && { cycle_start_day }),
		...(carry_forward !== undefined && { carry_forward })
	});
	getWallet(id).refresh();
	return WalletSchema.parse(record);
});

export const updateCategoryColor = command(
	z.object({
		id: z.string(),
		categoryName: z.string(),
		color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex color')
	}),
	async ({ id, categoryName, color }) => {
		const pb = getPb();
		const wallet = WalletSchema.parse(await pb.collection('wallets').getOne(id, { requestKey: null }));
		const categories = wallet.categories.map((c) =>
			c.name === categoryName ? { ...c, color } : c
		);
		const record = await pb.collection('wallets').update(id, { categories });
		getWallet(id).refresh();
		// getWallets().refresh();
		return WalletSchema.parse(record);
	}
);

export const recalculateBalance = command(z.string(), async (walletId) => {
	const pb = getPb();
	const wallet = WalletSchema.parse(await pb.collection('wallets').getOne(walletId, { requestKey: null }));
	const records = await pb.collection('transactions').getFullList({
		filter: transactionFilter(pb, { walletId }),
		requestKey: null
	});
	const transactions = records.map((r) => TransactionSchema.parse(r));
	const transactionSum = transactions.reduce((sum, t) => sum + t.amount, 0);
	const incomeSum = transactions
		.filter((t) => t.amount > 0 && !t.balance_adjustment)
		.reduce((sum, t) => sum + t.amount, 0);
	const newBalance = wallet.initial_balance + transactionSum;
	const newTotalFunded = wallet.initial_balance + incomeSum;
	const batch = pb.createBatch();
	batch
		.collection('wallets')
		.update(
			walletId,
			{ balance: newBalance, total_funded: newTotalFunded },
			ifUnchanged({ balance: wallet.balance })
		);
	const [updated] = await batch.send({ requestKey: null });
	getWallet(walletId).refresh();
	// getWallets().refresh();
	return WalletSchema.parse(updated.body);
});
