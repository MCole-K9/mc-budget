import type PocketBase from 'pocketbase';
import { TransactionSchema, type Wallet } from '#lib/schemas/budget.ts';
import { walletChange } from '#lib/utils/balance.ts';
import { ifUnchanged } from './transactionQueries';

type Batch = ReturnType<PocketBase['createBatch']>;

/**
 * Queues a transfer between two wallets as a linked debit/credit pair sharing a transfer_id: the
 * debit and credit transactions are the first two requests added. Returns the transfer_id.
 * `debitAmount` is in the source wallet's currency, `creditAmount` in the destination's.
 */
export function addTransferToBatch(
	batch: Batch,
	input: {
		sourceWallet: Wallet;
		destWallet: Wallet;
		debitAmount: number;
		creditAmount: number;
		date: string;
		debitDescription: string;
		creditDescription: string;
	}
): string {
	const { sourceWallet, destWallet, debitAmount, creditAmount, date } = input;
	const transferId = crypto.randomUUID();
	const shared = { category: 'Transfer', date, transfer_id: transferId };

	batch.collection('transactions').create({
		...shared,
		wallet: sourceWallet.id,
		amount: -debitAmount,
		description: input.debitDescription
	});
	batch.collection('transactions').create({
		...shared,
		wallet: destWallet.id,
		amount: creditAmount,
		description: input.creditDescription
	});
	batch.collection('wallets').update(sourceWallet.id, walletChange(0, -debitAmount));
	batch.collection('wallets').update(destWallet.id, walletChange(0, creditAmount));

	return transferId;
}

/**
 * Deletes a transfer's transactions and the covers it funded (they would have no money behind
 * them), and reverses its effect on each wallet. Returns the ids of the wallets touched.
 */
export async function deleteTransfer(pb: PocketBase, transferId: string): Promise<string[]> {
	const filter = pb.filter('transfer_id = {:transferId}', { transferId });
	const [records, covers] = await Promise.all([
		pb.collection('transactions').getFullList({ filter, requestKey: null }),
		pb.collection('budget_covers').getFullList({ filter, fields: 'id', requestKey: null })
	]);
	const transactions = records.map((r) => TransactionSchema.parse(r));

	const batch = pb.createBatch();
	for (const cover of covers) batch.collection('budget_covers').delete(cover.id);
	for (const tx of transactions) {
		batch.collection('transactions').delete(tx.id, ifUnchanged({ amount: tx.amount }));
		batch.collection('wallets').update(tx.wallet, walletChange(tx.amount, 0));
	}
	await batch.send({ requestKey: null });

	return [...new Set(transactions.map((tx) => tx.wallet))];
}
