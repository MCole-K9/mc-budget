<script lang="ts">
	import {
		Command,
		CommandEmpty,
		CommandGroup,
		CommandGroupLabel,
		CommandInput,
		CommandItem,
		CommandList
	} from '@ui-sdk/svelte/command';
	import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/svelte/dialog';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { theme } from '#lib/stores/theme.svelte.ts';
	import { getWallets } from '#lib/wallets.remote.ts';
	import Icon, { type IconName } from './Icon.svelte';
	import { openAddTransaction } from './QuickAdd.svelte';

	interface Props {
		open: boolean;
		/** The app's pages; each href is already resolved */
		pages: { href: string; label: string; icon: IconName }[];
	}

	let { open = $bindable(), pages }: Props = $props();

	type Entry = {
		id: string;
		label: string;
		icon: IconName;
		keywords?: string[];
		run: () => unknown;
	};

	// Not awaited, so the search and its shortcut work at once. The wallets appear when they arrive.
	const walletQuery = getWallets();
	const wallets = $derived(walletQuery.current ?? []);

	const groups = $derived<{ label: string; entries: Entry[] }[]>([
		{
			label: 'Wallets',
			entries: wallets.map((w) => ({
				id: `wallet-${w.id}`,
				label: `${w.name} · ${w.currency}`,
				icon: 'wallet',
				run: () => goto(resolve('/wallets/[id]', { id: w.id }))
			}))
		},
		{
			label: 'Add a transaction',
			entries: wallets.map((w) => ({
				id: `add-${w.id}`,
				label: `Add to ${w.name} · ${w.currency}`,
				icon: 'plus',
				keywords: ['new', 'expense', 'income', 'transaction'],
				run: () => openAddTransaction(w.id)
			}))
		},
		{
			label: 'Go to',
			entries: pages.map((p) => ({
				id: `page-${p.href}`,
				label: p.label,
				icon: p.icon,
				// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller
				run: () => goto(p.href)
			}))
		},
		{
			label: 'More',
			entries: [
				{
					id: 'new-wallet',
					label: 'New wallet',
					icon: 'plus',
					keywords: ['create'],
					run: () => goto(resolve('/wallets/new'))
				},
				{
					id: 'theme',
					label: 'Switch light or dark theme',
					icon: 'moon',
					keywords: ['mode', 'colors'],
					run: () => theme.toggle()
				}
			]
		}
	]);

	function run(id: string) {
		open = false;
		const entry = groups.flatMap((g) => g.entries).find((e) => e.id === id);
		void entry?.run();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key.toLowerCase() !== 'k' || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
		// Not over another open dialog, such as a half-filled form
		if (!open && document.querySelector('[role="dialog"]')) return;
		e.preventDefault();
		open = !open;
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<Dialog bind:open>
	<DialogBackdrop class="dialog-backdrop" />
	<DialogContent initialFocus="input" class="jump-panel dialog-panel">
		<DialogTitle class="sr-only">Find a page or wallet</DialogTitle>
		<Command onAction={run} filter="contains" class="flex min-h-0 flex-1 flex-col">
			<div class="flex items-center gap-3 border-b border-base-300 px-4">
				<Icon name="search" class="size-4 text-base-content/65" />
				<CommandInput
					aria-label="Find a page or wallet"
					placeholder="Find a page or wallet"
					class="h-13 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-base-content/65"
				/>
				<button class="btn btn-ghost btn-xs" onclick={() => (open = false)}>Close</button>
			</div>
			<CommandEmpty
				class="text-center text-sm text-base-content/65 data-empty:px-4 data-empty:py-8"
			>
				Nothing matches that.
			</CommandEmpty>
			<CommandList class="min-h-0 flex-1 overflow-y-auto p-1.5">
				{#each groups as group (group.label)}
					{#if group.entries.length > 0}
						<CommandGroup>
							<CommandGroupLabel class="px-3 pt-3 pb-1 eyebrow">{group.label}</CommandGroupLabel>
							{#each group.entries as entry (entry.id)}
								<CommandItem
									value={entry.id}
									label={entry.label}
									keywords={entry.keywords}
									class="popup-item"
								>
									<Icon name={entry.icon} class="size-4 text-brand" />
									<span class="min-w-0 flex-1 truncate">{entry.label}</span>
								</CommandItem>
							{/each}
						</CommandGroup>
					{/if}
				{/each}
			</CommandList>
		</Command>
	</DialogContent>
</Dialog>
