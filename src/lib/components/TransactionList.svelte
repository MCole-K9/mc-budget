<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Transaction, Wallet } from '#lib/types/budget.ts';
	import EmptyState from './EmptyState.svelte';
	import Icon from './Icon.svelte';
	import TransactionGroups from './TransactionGroups.svelte';
	import TransactionRow from './TransactionRow.svelte';

	interface Props {
		transactions: Transaction[];
		wallet: Wallet;
		ondelete?: (transaction: Transaction) => void;
		onedit?: (transaction: Transaction) => void;
	}

	let { transactions, wallet, ondelete, onedit }: Props = $props();

	// The transaction whose actions are open on phones, where a row has no room for the buttons
	let openActionsId = $state<string | null>(null);

	function canEdit(transaction: Transaction): boolean {
		return !!onedit && !transaction.transfer_id && !transaction.balance_adjustment;
	}

	function getCategoryColor(transaction: Transaction): string | null {
		const cat = wallet.categories.find(
			(c) => c.name.toLowerCase() === transaction.category.toLowerCase()
		);
		return cat?.color ?? null;
	}
</script>

<!-- Icon buttons in the row; with `labelled`, larger buttons with text for touch screens -->
{#snippet actionButtons(transaction: Transaction, labelled: boolean)}
	{const size = $derived(labelled ? 'btn-sm' : 'btn-square btn-xs text-base-content/65')}
	{#if transaction.receipt}
		<a
			href={resolve('/receipts/[id]', { id: transaction.id })}
			target="_blank"
			rel="noopener noreferrer"
			class={['btn btn-ghost hover:text-base-content', size]}
			title="View receipt"
			aria-label="View receipt"
		>
			<Icon name="receipt" class="size-4" />
			{#if labelled}Receipt{/if}
		</a>
	{/if}
	{#if canEdit(transaction)}
		<button
			class={['btn btn-ghost hover:text-base-content', size]}
			onclick={() => onedit?.(transaction)}
			title="Edit transaction"
			aria-label="Edit transaction"
		>
			<Icon name="pencil" class="size-4" />
			{#if labelled}Edit{/if}
		</button>
	{/if}
	{#if ondelete}
		<button
			class={['btn btn-ghost hover:text-error', size]}
			onclick={() => ondelete(transaction)}
			title="Delete transaction"
			aria-label="Delete transaction"
		>
			<Icon name="trash" class="size-4" />
			{#if labelled}Delete{/if}
		</button>
	{/if}
{/snippet}

{#if transactions.length === 0}
	<EmptyState
		icon="receipt"
		title="No transactions in this period"
		description="Add one, or pick a different period above."
	/>
{:else}
	<TransactionGroups items={transactions}>
		{#snippet row(transaction)}
			{const open = $derived(openActionsId === transaction.id)}
			{const hasActions = $derived(!!transaction.receipt || canEdit(transaction) || !!ondelete)}
			<div>
				<TransactionRow
					{transaction}
					currency={wallet.currency}
					color={getCategoryColor(transaction)}
				>
					{#snippet actions()}
						<!-- Fixed width, so amounts line up whichever buttons a row has -->
						<div class="hidden w-19 items-center justify-end gap-0.5 sm:flex">
							{@render actionButtons(transaction, false)}
						</div>
						{#if hasActions}
							<button
								class="btn -mr-2 btn-square text-base-content/65 btn-ghost btn-sm sm:hidden"
								onclick={() => (openActionsId = open ? null : transaction.id)}
								aria-expanded={open}
								aria-label="Transaction options"
							>
								<Icon name="more" class="size-4" />
							</button>
						{/if}
					{/snippet}
				</TransactionRow>
				{#if open}
					<div class="flex flex-wrap justify-end gap-1 px-2 pb-2 sm:hidden">
						{@render actionButtons(transaction, true)}
					</div>
				{/if}
			</div>
		{/snippet}
	</TransactionGroups>
{/if}
