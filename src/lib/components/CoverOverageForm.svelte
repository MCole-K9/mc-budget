<script lang="ts" module>
	export type CoverRequest = {
		/** The over-budget category */
		category: string;
		overage: number;
		/** Date the cover is recorded on; it applies to any period containing this date */
		date: string;
		periodText: string;
		/** This wallet's category budgets for the same period */
		budgets: CategoryBudget[];
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { coverOverage, getCategoryBudgetsForDate } from '#lib/budgetCovers.remote.ts';
	import type { Wallet } from '#lib/types/budget.ts';
	import type { CategoryBudget } from '#lib/utils/budget.ts';
	import { formatShortDate, todayYmd } from '#lib/utils/dateRange.ts';
	import Select from './Select.svelte';
	import Input from './Input.svelte';
	import Button from './Button.svelte';
	import Alert from './Alert.svelte';
	import { formatCurrency, roundMoney } from '#lib/utils/format.ts';

	interface Props {
		wallet: Wallet;
		/** Read once when the form opens */
		request: CoverRequest;
		wallets: Wallet[];
		onCovered?: () => void;
		onSkip?: () => void;
	}

	let { wallet, request, wallets, onCovered, onSkip }: Props = $props();

	// Not reactive on purpose: the parent's request can read as null while async updates settle and
	// when the dialog closes
	const { category, overage, date, periodText, budgets } = untrack(() => request);

	const today = todayYmd();
	const ownOptions = budgets
		.filter((b) => b.name !== category)
		.sort((a, b) => b.remaining - a.remaining);
	const otherWallets = $derived(wallets.filter((w) => w.id !== wallet.id && !w.archived));

	const hasSource = $derived(ownOptions.length > 0 || otherWallets.length > 0);

	let sourceWalletId = $state(
		untrack(() => (ownOptions.length > 0 ? wallet.id : (otherWallets[0]?.id ?? wallet.id)))
	);
	let sourceCategory = $state(ownOptions[0]?.name ?? '');
	let amount = $state<number | ''>(untrack(() => roundMoney(overage, wallet.currency)));
	let submitting = $state(false);
	let error = $state('');

	const sourceWallet = $derived(
		sourceWalletId === wallet.id ? wallet : otherWallets.find((w) => w.id === sourceWalletId)
	);

	function optionLabel(b: CategoryBudget, currency: string): string {
		const left = b.remaining >= 0 ? `${formatCurrency(b.remaining, currency)} left` : `${formatCurrency(-b.remaining, currency)} over`;
		return `${b.name} · ${left}`;
	}

	function changeSourceWallet(id: string) {
		sourceWalletId = id;
		sourceCategory = id === wallet.id ? (ownOptions[0]?.name ?? '') : '';
	}

	function errorMessage(err: unknown): string {
		if (err instanceof Error) return err.message;
		return (err as { body?: { message?: string } })?.body?.message ?? 'Failed to cover overage';
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		if (!sourceCategory) {
			error = 'Choose where the money comes from';
			return;
		}
		if (!amount || Number(amount) <= 0) {
			error = 'Amount must be greater than 0';
			return;
		}
		submitting = true;
		error = '';
		try {
			await coverOverage({
				walletId: wallet.id,
				category,
				amount: Number(amount),
				date,
				sourceWalletId,
				sourceCategory
			});
			onCovered?.();
		} catch (err) {
			error = errorMessage(err);
		} finally {
			submitting = false;
		}
	}
</script>

<form onsubmit={handleSubmit} class="space-y-4">
	<div class="rounded-box bg-error/8 p-4 text-sm">
		<p>
			<strong>{category}</strong> is
			<strong class="text-error">{formatCurrency(overage, wallet.currency)}</strong> over budget for
			{periodText}.
		</p>
		<p class="mt-1 text-base-content/65">
			{#if hasSource}
				Where should the extra money come from? The cover is dated {formatShortDate(date)}, so it also
				counts in other periods with that date.
			{:else}
				There is no other category or wallet to take it from. Add income to this wallet{wallet.carry_forward
					? ''
					: ', or turn on Carry forward to use money left from earlier periods'}.
			{/if}
		</p>
	</div>

	{#if error}
		<Alert type="error">{error}</Alert>
	{/if}

	{#if otherWallets.length > 0}
		<Select
			label="From wallet"
			value={sourceWalletId}
			onchange={(e) => changeSourceWallet(e.currentTarget.value)}
		>
			{#if ownOptions.length > 0}
				<option value={wallet.id}>This wallet ({wallet.name})</option>
			{/if}
			{#each otherWallets as w (w.id)}
				<option value={w.id}>{w.name}{w.currency !== wallet.currency ? ` (${w.currency})` : ''}</option>
			{/each}
		</Select>
	{/if}

	{#if sourceWalletId === wallet.id}
		{#if ownOptions.length > 0}
			<Select label="Take it from category" bind:value={sourceCategory}>
				{#each ownOptions as b (b.name)}
					<option value={b.name}>{optionLabel(b, wallet.currency)}</option>
				{/each}
			</Select>
		{/if}
	{:else if sourceWallet}
		<svelte:boundary>
			{const other = $derived(await getCategoryBudgetsForDate({ walletId: sourceWallet.id, date, today }))}
			<Select label="Take it from category in {sourceWallet.name}" bind:value={sourceCategory}>
				<option value="" disabled>Choose a category</option>
				{#each other.categories as b (b.name)}
					<option value={b.name}>{optionLabel(b, sourceWallet.currency)}</option>
				{/each}
			</Select>
			<p class="text-xs text-base-content/65">
				The money moves from {sourceWallet.name} into this wallet{sourceWallet.currency !== wallet.currency
					? `, converted from ${sourceWallet.currency} at today's rate`
					: ''}. It covers only {category} rather than counting as income.
			</p>

			{#snippet pending()}
				<span class="loading loading-spinner loading-sm"></span>
			{/snippet}
			{#snippet failed(err)}
				<Alert type="error">{errorMessage(err)}</Alert>
			{/snippet}
		</svelte:boundary>
	{/if}

	{#if hasSource}
		<Input
			type="number"
			label="Amount ({wallet.currency})"
			min="0.01"
			step="0.01"
			inputmode="decimal"
			required
			bind:value={amount}
		/>
	{/if}

	<div class="flex gap-2 pt-2">
		<Button type="button" variant="ghost" class="flex-1" onclick={onSkip}>Leave over budget</Button>
		{#if hasSource}
			<Button type="submit" variant="primary" class="flex-1" loading={submitting}>Cover overage</Button>
		{/if}
	</div>
</form>
