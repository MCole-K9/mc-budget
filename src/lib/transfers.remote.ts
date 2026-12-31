import { form } from '$app/server';
import { invalid } from '@sveltejs/kit';
import { getPb } from '#lib/server/db.ts';
import { WalletSchema, TransactionSchema, TransferFormSchema } from '#lib/schemas/budget.ts';
import { getExchangeRate } from '#lib/server/exchangeRates.ts';
import { addTransferToBatch } from '#lib/server/transfers.ts';
import { roundMoney } from '#lib/utils/format.ts';

export const transferBetweenWallets = form(TransferFormSchema, async (input) => {
	if (input.sourceWalletId === input.destWalletId) {
		invalid('Source and destination wallets must be different');
	}

	const pb = getPb();
	const wallets = await pb.collection('wallets').getFullList({
		filter: pb.filter('id = {:sourceWalletId} || id = {:destWalletId}', input),
		requestKey: null
	});
	const sourceWalletRecord = wallets.find((w) => w.id === input.sourceWalletId);
	const destWalletRecord = wallets.find((w) => w.id === input.destWalletId);

	if (!sourceWalletRecord) {
		invalid('Source wallet not found');
	}
	if (!destWalletRecord) {
		invalid('Destination wallet not found');
	}

	const sourceWallet = WalletSchema.parse(sourceWalletRecord);
	const destWallet = WalletSchema.parse(destWalletRecord);

	const rate = await getExchangeRate(sourceWallet.currency, destWallet.currency);
	if (rate === null) {
		invalid(
			`Could not get exchange rate from ${sourceWallet.currency} to ${destWallet.currency}. Please try again later.`
		);
	}
	const debitAmount = roundMoney(input.amount, sourceWallet.currency);
	const creditAmount = roundMoney(debitAmount * rate, destWallet.currency);
	if (debitAmount <= 0 || creditAmount <= 0) invalid('Amount is too small to transfer');

	const batch = pb.createBatch();
	addTransferToBatch(batch, {
		sourceWallet,
		destWallet,
		debitAmount,
		creditAmount,
		date: input.date,
		debitDescription: input.description?.trim() || `Transfer to ${destWallet.name}`,
		creditDescription: input.description?.trim() || `Transfer from ${sourceWallet.name}`
	});
	const [debit, credit] = await batch.send({ requestKey: null });

	// No refresh here: a form without one makes SvelteKit refresh every query on the page
	return { debit: TransactionSchema.parse(debit.body), credit: TransactionSchema.parse(credit.body) };
});
