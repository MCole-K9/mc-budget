<script lang="ts" module>
	/** Opens the add form on a wallet's page. The wallet page reads and clears this state. */
	export function openAddTransaction(walletId: string) {
		return goto(resolve('/wallets/[id]', { id: walletId }), { state: { addTransaction: true } });
	}
</script>

<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import {
		Menu,
		MenuContent,
		MenuGroup,
		MenuGroupLabel,
		MenuItem,
		MenuTrigger
	} from '@ui-sdk/svelte/menu';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { getWallets } from '#lib/wallets.remote.ts';
	import Icon from './Icon.svelte';

	interface Props {
		/** Classes for the button */
		class?: ClassValue;
		/** Draw it as an item of the phone's bottom bar */
		dock?: boolean;
		side?: 'top' | 'bottom';
	}

	let { class: className, dock = false, side = 'bottom' }: Props = $props();

	// Empty on a failed load, so the page's own error shows. The next refresh fills it again.
	const wallets = $derived(await getWallets().catch(() => []));

	// On a wallet's page, or with a single wallet, there is nothing to choose
	const target = $derived(
		page.route.id === '/wallets/[id]'
			? page.params.id
			: wallets.length === 1
				? wallets[0].id
				: undefined
	);
</script>

{#snippet content()}
	{#if dock}
		<span
			class="-mt-1.5 -mb-0.5 grid size-7 place-items-center rounded-full bg-primary text-primary-content"
		>
			<Icon name="plus" class="size-4.5" />
		</span>
		<span class="dock-label">Add<span class="sr-only"> transaction</span></span>
	{:else}
		<Icon name="plus" class="size-4" />
		Add transaction
	{/if}
{/snippet}

{#if target}
	<button class={className} onclick={() => openAddTransaction(target)}>{@render content()}</button>
{:else if wallets.length > 1}
	<Menu presentation="auto" onAction={(id) => void openAddTransaction(id)}>
		<MenuTrigger class={className}>{@render content()}</MenuTrigger>
		<MenuContent
			{side}
			align="start"
			sideOffset={8}
			class="max-h-(--available-height) w-64 overflow-y-auto popup p-1.5 sheet-popup"
		>
			<MenuGroup>
				<MenuGroupLabel class="block px-3 py-2 eyebrow">Add to which wallet?</MenuGroupLabel>
				{#each wallets as wallet (wallet.id)}
					<MenuItem value={wallet.id} class="popup-item">
						<Icon name="wallet" class="size-4 text-brand" />
						<span class="min-w-0 flex-1 truncate">{wallet.name}</span>
						<span class="text-xs text-base-content/65">{wallet.currency}</span>
					</MenuItem>
				{/each}
			</MenuGroup>
		</MenuContent>
	</Menu>
{/if}
