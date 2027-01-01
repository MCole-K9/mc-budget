<script lang="ts">
	import { untrack } from 'svelte';
	import { transferBetweenWallets } from '#lib/transfers.remote.ts';
	import type { Wallet } from '#lib/types/budget.ts';
	import Select from './Select.svelte';
	import { todayYmd } from '#lib/utils/dateRange.ts';
	import { CONNECTION_LOST_MESSAGE, submitOrKeepInput } from '#lib/utils/connection.ts';
	import Input from './Input.svelte';
	import Button from './Button.svelte';
	import Alert from './Alert.svelte';
	import EmptyState from './EmptyState.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		sourceWallet: Wallet;
		wallets: Wallet[];
		onSuccess?: () => void;
		onCancel?: () => void;
	}

	let { sourceWallet, wallets, onSuccess, onCancel }: Props = $props();

	// An instance of its own, so a cancelled transfer does not fill in the next one
	const transfer = untrack(() => transferBetweenWallets.for(sourceWallet.id));

	const destWallets = $derived(wallets.filter((w) => w.id !== sourceWallet.id));
	const destOptions = $derived(destWallets.map((w) => ({ value: w.id, label: w.name })));
	const notifySuccess = () => onSuccess?.();
	const todayLocal = todayYmd();

	let connectionLost = $state(false);
	let lastResultId = untrack(() => transfer.result?.debit?.id ?? '');

	$effect(() => {
		const result = transfer.result;
		if (result?.debit?.id && result.debit.id !== lastResultId) {
			lastResultId = result.debit.id;
			notifySuccess();
		}
	});
</script>

<form
	{...transfer.enhance(async (form) => {
		connectionLost = !(await submitOrKeepInput(form));
	})}
	class="space-y-4"
>
	<input {...transfer.fields.sourceWalletId.as('hidden', sourceWallet.id)} />

	{#each transfer.fields.allIssues() as issue (issue.message)}
		<Alert type="error">{issue.message}</Alert>
	{/each}

	{#if destWallets.length === 0}
		<EmptyState
			plain
			icon="wallet"
			title="No other wallets"
			description="Create another wallet to move money between them."
		/>
	{:else}
		<div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
			<div class="flex min-w-0 flex-col gap-1.5">
				<span class="text-sm font-medium text-base-content/80">From</span>
				<div class="input w-full bg-base-200/60">
					<span class="truncate font-medium">{sourceWallet.name}</span>
				</div>
			</div>
			<span class="grid size-10 place-items-center text-base-content/65">
				<Icon name="arrow-right" class="size-4" />
			</span>
			<Select
				{...transfer.fields.destWalletId.as('select', destWallets[0]?.id)}
				label="To"
				options={destOptions}
				required
			/>
		</div>

		<Input
			{...transfer.fields.amount.as('number')}
			label="Amount ({sourceWallet.currency})"
			placeholder="0.00"
			min="0.01"
			step="0.01"
			inputmode="decimal"
			required
		/>

		<Input
			{...transfer.fields.description.as('text')}
			label="Description (optional)"
			placeholder="e.g. Moving savings"
		/>

		<Input
			{...transfer.fields.date.as('date', todayLocal)}
			label="Date"
			required
		/>

		{#if connectionLost}
			<Alert type="error">{CONNECTION_LOST_MESSAGE}</Alert>
		{/if}

		<div class="flex gap-2 pt-2">
			{#if onCancel}
				<Button type="button" variant="ghost" class="flex-1" onclick={onCancel}>Cancel</Button>
			{/if}
			<Button type="submit" variant="primary" class="flex-1" loading={!!transfer.pending}>
				Transfer
			</Button>
		</div>
	{/if}
</form>
