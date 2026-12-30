import { z } from 'zod';
import { query, command, form } from '$app/server';
import { invalid } from '@sveltejs/kit';
import { getPb } from '$lib/server/db';
import { computeWalletSummary } from '$lib/server/walletSummary';
import { TransactionSchema, WalletSchema, UpdateTransactionInputSchema } from '$lib/schemas/budget';
import { roundMoney } from '$lib/utils/format';
import { balanceAsOf, walletChange } from '$lib/utils/balance';
import { rankExpenses } from '$lib/utils/budget';
import { getFirstRecurrence } from '$lib/utils/dateRange';
import { fetchRates } from '$lib/server/exchangeRates';
import { getOpeningBalances } from '$lib/server/openingBalances';
import { getTotalsAfter, ifUnchanged, transactionFilter } from '$lib/server/transactionQueries';
import { deleteTransfer } from '$lib/server/transfers';
import { getBaseCurrency } from '$lib/server/userSettings';
import { getUpcomingTotals, getWallet } from '$lib/wallets.remote';

export const getTransactions = query(z.string().min(1), async (walletId) => {
	const pb = getPb();
	const records = await pb.collection('transactions').getFullList({
		filter: transactionFilter(pb, { walletId }),
		sort: '-date,-created',
		requestKey: null
	});
	return records.map((r) => TransactionSchema.parse(r));
});

const GetTransactionSummarySchema = z.object({
	walletId: z.string().min(1),
	startDate: z.string().optional(),
	endDate: z.string().optional()
});

export const getTransactionSummary = query(GetTransactionSummarySchema, (input) =>
	computeWalletSummary(getPb(), input)
);

const GetTransactionsPagedSchema = z.object({
	walletId: z.string().min(1),
	page: z.number().default(1),
	perPage: z.number().default(15),
	startDate: z.string().optional(),
	endDate: z.string().optional()
});

export const getTransactionsPaged = query(GetTransactionsPagedSchema, async (input) => {
	const pb = getPb();
	const result = await pb.collection('transactions').getList(input.page, input.perPage, {
		filter: transactionFilter(pb, input),
		sort: '-date,-created',
		requestKey: null
	});

	return {
		items: result.items.map((r) => TransactionSchema.parse(r)),
		totalItems: result.totalItems,
		totalPages: result.totalPages,
		page: result.page
	};
});

const GetAllTransactionsPagedSchema = z.object({
	page: z.number().default(1),
	perPage: z.number().default(25),
	startDate: z.string().optional(),
	endDate: z.string().optional()
});

export const getAllTransactionsPaged = query(GetAllTransactionsPagedSchema, async (input) => {
	const pb = getPb();
	const result = await pb.collection('transactions').getList(input.page, input.perPage, {
		filter: transactionFilter(pb, input),
		sort: '-date,-created',
		expand: 'wallet',
		requestKey: null
	});

	return {
		items: result.items.map((r) => {
			const tx = TransactionSchema.parse(r);
			const w = r.expand?.['wallet'] as Record<string, unknown> | undefined;
			const cats = Array.isArray(w?.categories)
				? (w.categories as { name: string; color: string }[])
				: [];
			const catColor = cats.find((c) => c.name.toLowerCase() === tx.category.toLowerCase())?.color ?? null;
			return {
				...tx,
				date: tx.date.split('T')[0].split(' ')[0],
				walletName: String(w?.name ?? ''),
				currency: String(w?.currency ?? ''),
				categoryColor: catColor
			};
		}),
		totalItems: result.totalItems,
		totalPages: result.totalPages,
		page: result.page
	};
});

const GetAllTransactionsSummarySchema = z.object({
	startDate: z.string().optional(),
	endDate: z.string().optional()
});

export const getAllTransactionsSummary = query(GetAllTransactionsSummarySchema, async (input) => {
	const pb = getPb();
	const openings = await getOpeningBalances(pb, input);
	const records = await pb.collection('transactions').getFullList({
		filter: transactionFilter(pb, input),
		// `fields` also filters `expand`, so the wallet fields must be listed explicitly
		fields: 'amount,transfer_id,balance_adjustment,expand.wallet.currency',
		expand: 'wallet',
		requestKey: null
	});

	const byCurrency: Record<string, { income: number; expense: number }> = {};

	for (const r of records) {
		const w = r.expand?.['wallet'] as Record<string, unknown> | undefined;
		const currency = String(w?.currency ?? 'USD');
		if (r.transfer_id || r.balance_adjustment) continue;
		const amount = Number(r.amount) || 0;
		if (!byCurrency[currency]) byCurrency[currency] = { income: 0, expense: 0 };
		if (amount > 0) byCurrency[currency].income += amount;
		else byCurrency[currency].expense += Math.abs(amount);
	}

	for (const opening of openings) {
		byCurrency[opening.currency] ??= { income: 0, expense: 0 };
		byCurrency[opening.currency].income += opening.amount;
	}

	return { byCurrency };
});

const GetReportInputSchema = z.object({
	walletId: z.string().optional(),
	startDate: z.string().optional(),
	endDate: z.string().optional()
});

type TopExpense = {
	id: string;
	description: string;
	category: string;
	amount: number;
	currency: string;
	walletName: string;
	date: string;
	color: string;
};

export const getReport = query(GetReportInputSchema, async (input) => {
	const pb = getPb();
	const openings = await getOpeningBalances(pb, input);
	const records = await pb.collection('transactions').getFullList({
		filter: transactionFilter(pb, input),
		expand: 'wallet',
		sort: 'date',
		requestKey: null
	});

	const byCurrency: Record<string, { income: number; expense: number }> = {};
	const byCategory: Record<string, Record<string, { spent: number; color: string }>> = {};
	const byMonth: Record<string, Record<string, { income: number; expense: number }>> = {};
	const expenses: TopExpense[] = [];

	for (const r of records) {
		const isTransfer = !!r.transfer_id;
		const isAdjustment = !!r.balance_adjustment;
		const amount = Number(r.amount) || 0;
		const date = String(r.date).split('T')[0].split(' ')[0];
		const month = date.slice(0, 7);
		const w = r.expand?.['wallet'] as Record<string, unknown> | undefined;
		const currency = String(w?.currency ?? 'USD');
		const cats = Array.isArray(w?.categories) ? (w.categories as { name: string; color: string }[]) : [];
		const category = String(r.category);
		const color = cats.find((c) => c.name.toLowerCase() === category.toLowerCase())?.color ?? '#9ca3af';

		if (!isTransfer && !isAdjustment) {
			if (!byCurrency[currency]) byCurrency[currency] = { income: 0, expense: 0 };
			if (amount > 0) byCurrency[currency].income += amount;
			else byCurrency[currency].expense += Math.abs(amount);
		}

		if (!isTransfer && !isAdjustment && amount < 0) {
			if (!byCategory[currency]) byCategory[currency] = {};
			if (!byCategory[currency][category]) byCategory[currency][category] = { spent: 0, color };
			byCategory[currency][category].spent += Math.abs(amount);
		}

		if (!isTransfer && !isAdjustment) {
			if (!byMonth[month]) byMonth[month] = {};
			if (!byMonth[month][currency]) byMonth[month][currency] = { income: 0, expense: 0 };
			if (amount > 0) byMonth[month][currency].income += amount;
			else byMonth[month][currency].expense += Math.abs(amount);
		}

		if (!isTransfer && !isAdjustment && amount < 0) {
			expenses.push({
				id: String(r.id),
				description: String(r.description || ''),
				category,
				amount: Math.abs(amount),
				currency,
				walletName: String(w?.name ?? ''),
				date,
				color
			});
		}
	}


	// A wallet's starting balance is income on the day it opened
	for (const { currency, amount, date } of openings) {
		byCurrency[currency] ??= { income: 0, expense: 0 };
		byCurrency[currency].income += amount;
		const month = (byMonth[date.slice(0, 7)] ??= {});
		month[currency] ??= { income: 0, expense: 0 };
		month[currency].income += amount;
	}

	// Amounts in different currencies are only comparable once converted
	const mixed = new Set(expenses.map((e) => e.currency)).size > 1;
	const rates = mixed ? await fetchRates(await getBaseCurrency()) : {};
	const topExpenses = (
		mixed ? rankExpenses(expenses, rates) : expenses.sort((a, b) => b.amount - a.amount)
	).slice(0, 10);

	return { byCurrency, byCategory, byMonth, topExpenses };
});

/** An id in PocketBase's format, to link records created in the same batch. */
function newRecordId(): string {
	return crypto.randomUUID().replaceAll('-', '').slice(0, 15);
}

const CreateTransactionFormSchema = z.object({
	walletId: z.string().min(1, 'Wallet ID required'),
	isExpense: z.string(),
	category: z.string().optional().default(''),
	incomeSource: z.string().optional(),
	amount: z.number().gt(0, 'Amount must be greater than 0'),
	description: z.string().optional(),
	date: z.string().refine((v) => !isNaN(Date.parse(v)), 'Invalid date format'),
	receipt: z.instanceof(File).optional(),
	recurring: z.string().optional(),
	recur_day: z.number().optional(),
	/** The user's local date */
	today: z.iso.date()
});

export const createTransaction = form(CreateTransactionFormSchema, async (input) => {
	const pb = getPb();
	const walletRecord = await pb.collection('wallets').getOne(input.walletId, { requestKey: null });
	const wallet = WalletSchema.parse(walletRecord);

	const isExpense = input.isExpense === 'true';
	const finalAmount = isExpense ? -Math.abs(input.amount) : Math.abs(input.amount);
	const finalCategory = isExpense
		? input.category || ''
		: input.incomeSource?.trim() || 'Income';

	if (isExpense) {
		const categoryExists = wallet.categories.some(
			(c) => c.name.toLowerCase() === (input.category || '').toLowerCase()
		);
		if (!categoryExists) {
			invalid(`Category "${input.category}" does not exist in this wallet`);
		}
	}

	const isRecurring = input.recurring === 'true';
	const recurDay = isRecurring ? Math.min(28, Math.max(1, input.recur_day ?? 1)) : 0;

	const amount = roundMoney(finalAmount, wallet.currency);
	if (amount === 0) invalid('Amount is too small for this currency');
	const description = input.description?.trim() || '';
	const scheduleId = isRecurring ? newRecordId() : '';

	// One database transaction, so the wallet always matches its transactions
	const batch = pb.createBatch();
	batch.collection('transactions').create({
		wallet: input.walletId,
		category: finalCategory,
		amount,
		description,
		date: input.date,
		recurring: isRecurring,
		recur_day: recurDay,
		recurring_source_id: scheduleId,
		...(input.receipt && input.receipt.size > 0 && { receipt: input.receipt })
	});
	batch.collection('wallets').update(input.walletId, walletChange(0, amount));
	if (isRecurring) {
		batch.collection('recurring_schedules').create({
			id: scheduleId,
			wallet: input.walletId,
			category: finalCategory,
			description,
			amount,
			recur_day: recurDay,
			active: true,
			next_date: getFirstRecurrence(input.date, recurDay, new Date(`${input.today}T00:00:00`))
		});
	}
	const [created] = await batch.send({ requestKey: null });

	getTransactions(input.walletId).refresh();
	getUpcomingTotals(input.today).refresh();
	getWallet(input.walletId).refresh();

	return TransactionSchema.parse(created.body);
});

const ResetWalletBalanceSchema = z.object({
	walletId: z.string().min(1, 'Wallet ID required'),
	date: z.string().refine((v) => !isNaN(Date.parse(v)), 'Invalid date format')
});

export const resetWalletBalance = command(ResetWalletBalanceSchema, async ({ walletId, date }) => {
	const pb = getPb();
	const wallet = WalletSchema.parse(
		await pb.collection('wallets').getOne(walletId, { requestKey: null })
	);

	// Transactions dated later still apply after the reset
	const upcoming = await getTotalsAfter(pb, date, walletId);
	if (balanceAsOf(wallet, upcoming) === 0) return { success: true, adjustment: null };
	// Not rounded: older balances can hold fractions that the currency doesn't show
	const balance = wallet.balance - (upcoming[walletId] ?? 0);

	const batch = pb.createBatch();
	batch.collection('transactions').create({
		wallet: walletId,
		category: 'Balance adjustment',
		amount: -balance,
		description: 'Wallet reconciled to zero',
		date,
		balance_adjustment: true
	});
	batch
		.collection('wallets')
		// Every transaction change updates the wallet, even one that only moves a date
		.update(walletId, walletChange(0, -balance, true), ifUnchanged({ updated: wallet.updated }));
	const [created] = await batch.send({ requestKey: null });
	const adjustment = TransactionSchema.parse(created.body);

	getTransactions(walletId).refresh();
	getWallet(walletId).refresh();
	return { success: true, adjustment };
});

export const updateTransaction = command(UpdateTransactionInputSchema, async (input) => {
	const pb = getPb();
	const existing = TransactionSchema.parse(
		await pb.collection('transactions').getOne(input.id, { requestKey: null })
	);
	if (existing.wallet !== input.walletId) {
		throw new Error('Transaction does not belong to the specified wallet');
	}
	if (existing.balance_adjustment) {
		throw new Error('Balance adjustments cannot be edited. Delete the adjustment instead.');
	}
	if (existing.transfer_id) {
		throw new Error('Transfers cannot be edited. Delete the transfer instead.');
	}

	const wallet = WalletSchema.parse(
		await pb.collection('wallets').getOne(input.walletId, { requestKey: null })
	);

	// Keep an older amount as it is when only other fields change
	const amount =
		input.amount === Math.abs(existing.amount)
			? input.amount
			: roundMoney(input.amount, wallet.currency);
	if (amount === 0) throw new Error('Amount is too small for this currency');
	const finalAmount = input.isExpense ? -amount : amount;
	const finalCategory = input.isExpense
		? input.category
		: input.incomeSource?.trim() || 'Income';

	if (input.isExpense) {
		const categoryExists = wallet.categories.some(
			(c) => c.name.toLowerCase() === input.category.toLowerCase()
		);
		if (!categoryExists) {
			throw new Error(`Category "${input.category}" does not exist in this wallet`);
		}
	}

	const batch = pb.createBatch();
	batch.collection('transactions').update(
		input.id,
		{
			category: finalCategory,
			amount: finalAmount,
			description: input.description?.trim() || '',
			date: input.date
		},
		ifUnchanged({ amount: existing.amount })
	);
	batch
		.collection('wallets')
		.update(input.walletId, walletChange(existing.amount, finalAmount));
	const [updated] = await batch.send({ requestKey: null });

	getTransactions(input.walletId).refresh();
	getWallet(input.walletId).refresh();

	return TransactionSchema.parse(updated.body);
});

export const deleteTransaction = command(
	z.object({ id: z.string(), walletId: z.string() }),
	async ({ id, walletId }) => {
		const pb = getPb();
		const transaction = TransactionSchema.parse(
			await pb.collection('transactions').getOne(id, { requestKey: null })
		);
		if (transaction.wallet !== walletId) {
			throw new Error('Transaction does not belong to the specified wallet');
		}

		// If this is a transfer, also delete and reverse the linked counterpart
		if (transaction.transfer_id) {
			// A cover funded by this transfer goes with it: it would have no money behind it
			const touchedWalletIds = await deleteTransfer(pb, transaction.transfer_id);

			for (const walletIdToRefresh of touchedWalletIds) {
				getTransactions(walletIdToRefresh).refresh();
				getWallet(walletIdToRefresh).refresh();
			}

			return { success: true };
		}

		const batch = pb.createBatch();
		batch.collection('transactions').delete(id, ifUnchanged({ amount: transaction.amount }));
		batch
			.collection('wallets')
			.update(transaction.wallet, walletChange(transaction.amount, 0, transaction.balance_adjustment));
		await batch.send({ requestKey: null });

		getTransactions(transaction.wallet).refresh();
		getWallet(transaction.wallet).refresh();
		return { success: true };
	}
);
