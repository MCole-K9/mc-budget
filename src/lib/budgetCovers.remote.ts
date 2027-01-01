import { z } from 'zod';
import { query, command } from '$app/server';
import { error } from '@sveltejs/kit';
import { getPb } from '#lib/server/db.ts';
import { computeWalletSummary } from '#lib/server/walletSummary.ts';
import { getExchangeRate } from '#lib/server/exchangeRates.ts';
import { addTransferToBatch, deleteTransfer } from '#lib/server/transfers.ts';
import { WalletSchema, type Wallet } from '#lib/schemas/budget.ts';
import { getBudgetPeriodForDate } from '#lib/utils/dateRange.ts';
import { getCategoryBudgets } from '#lib/utils/budget.ts';
import { roundMoney } from '#lib/utils/format.ts';
import { getWallet } from '#lib/wallets.remote.ts';

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

async function loadWallet(id: string): Promise<Wallet> {
	return WalletSchema.parse(await getPb().collection('wallets').getOne(id, { requestKey: null }));
}

function findCategory(wallet: Wallet, name: string) {
	const category = wallet.categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
	if (!category) error(400, `Category "${name}" does not exist in ${wallet.name}`);
	return category;
}

const BudgetsForDateSchema = z.object({ walletId: z.string().min(1), date: ymd, today: ymd });

async function loadCategoryBudgets({ walletId, date, today }: z.infer<typeof BudgetsForDateSchema>) {
	const wallet = await loadWallet(walletId);
	const { period, ...range } = getBudgetPeriodForDate(wallet, date, new Date(`${today}T00:00:00`));
	const summary = await computeWalletSummary(getPb(), { walletId, ...range });
	return {
		period,
		...range,
		categories: getCategoryBudgets(wallet, summary, range, today)
	};
}

/**
 * Category budgets for the wallet's default period containing `date` (see getBudgetPeriodForDate).
 * `today` is the client's local date, so relative periods match what the user sees.
 */
export const getCategoryBudgetsForDate = query(BudgetsForDateSchema, loadCategoryBudgets);

/**
 * The same budgets, for use right after a save. It only reads, but it is a command because a
 * query awaited in an event handler can return its cached result from before the save.
 */
export const checkCategoryBudgets = command(BudgetsForDateSchema, loadCategoryBudgets);

/**
 * Moves `amount` of budget onto an over-budget category from another category. From another
 * wallet, the money moves too: `amount` is transferred in (converted from the source currency).
 */
export const coverOverage = command(
	z.object({
		walletId: z.string().min(1),
		category: z.string().min(1),
		amount: z.number().gt(0, 'Amount must be greater than 0'),
		date: ymd,
		sourceWalletId: z.string().min(1),
		sourceCategory: z.string().min(1)
	}),
	async (input) => {
		const pb = getPb();
		const wallet = await loadWallet(input.walletId);
		const category = findCategory(wallet, input.category);
		const sameWallet = input.sourceWalletId === input.walletId;
		const sourceWallet = sameWallet ? wallet : await loadWallet(input.sourceWalletId);
		const sourceCategory = findCategory(sourceWallet, input.sourceCategory);

		if (sameWallet && sourceCategory.name === category.name) {
			error(400, 'Choose a different category to cover the overage');
		}

		const amount = roundMoney(input.amount, wallet.currency);
		let sourceAmount = amount;
		let transferId = '';
		if (amount <= 0) error(400, 'Amount is too small for this currency');
		const batch = pb.createBatch();

		if (!sameWallet) {
			// Units of the source currency per unit of this wallet's currency
			const rate = await getExchangeRate(wallet.currency, sourceWallet.currency);
			if (rate === null) {
				error(503, `Could not get exchange rate from ${wallet.currency} to ${sourceWallet.currency}. Please try again later.`);
			}
			sourceAmount = roundMoney(amount * rate, sourceWallet.currency);
			if (sourceAmount <= 0) error(400, `Amount is too small in ${sourceWallet.currency}`);

			transferId = addTransferToBatch(batch, {
				sourceWallet,
				destWallet: wallet,
				debitAmount: sourceAmount,
				creditAmount: amount,
				date: input.date,
				debitDescription: `Covers ${category.name} overage in ${wallet.name}`,
				creditDescription: `${category.name} overage covered from ${sourceWallet.name}`
			});
		}

		batch.collection('budget_covers').create({
			wallet: wallet.id,
			category: category.name,
			amount,
			source_wallet: sourceWallet.id,
			source_category: sourceCategory.name,
			source_amount: sourceAmount,
			date: input.date,
			transfer_id: transferId
		});
		await batch.send({ requestKey: null });

		if (!sameWallet) {
			refreshBalances(wallet.id);
			refreshBalances(sourceWallet.id);
		}
		return { success: true };
	}
);

/**
 * Removes a cover; a cross-wallet cover's transfer is reversed too. If the source wallet has been
 * deleted there is nowhere to return the money, so it stays here as ordinary income.
 */
export const removeBudgetCover = command(z.object({ id: z.string().min(1) }), async ({ id }) => {
	const pb = getPb();
	const cover = await pb.collection('budget_covers').getOne(id, { requestKey: null });
	const transferId = String(cover.transfer_id || '');

	if (transferId && cover.source_wallet) {
		const touchedWalletIds = await deleteTransfer(pb, transferId);
		for (const walletId of touchedWalletIds) refreshBalances(walletId);
	} else {
		await pb.collection('budget_covers').delete(id, { requestKey: null });
	}
	return { success: true };
});

function refreshBalances(walletId: string) {
	getWallet(walletId).refresh();
}
