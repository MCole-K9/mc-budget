import { form } from '$app/server';
import { invalid } from '@sveltejs/kit';
import { getPb } from '$lib/server/db';
import { WalletSchema, TransactionSchema, TransferFormSchema } from '$lib/schemas/budget';
import { getExchangeRate } from '$lib/server/exchangeRates';
import { addTransferToBatch } from '$lib/server/transfers';
import { roundMoney } from '$lib/utils/format';
import { getTransactions } from '$lib/transactions.remote';
import { getWallet, getWallets } from '$lib/wallets.remote';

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
	const creditAmount = roundMoney(input.amount * rate, destWallet.currency);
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

	getTransactions(input.sourceWalletId).refresh();
	getWallet(input.sourceWalletId).refresh();
	getWallets().refresh();

	return { debit: TransactionSchema.parse(debit.body), credit: TransactionSchema.parse(credit.body) };
});
