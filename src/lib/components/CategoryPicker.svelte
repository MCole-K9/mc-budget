<script lang="ts">
	import {
		Select,
		SelectContent,
		SelectItem,
		SelectItemIndicator,
		SelectLabel,
		SelectTrigger,
		SelectValue
	} from '@ui-sdk/svelte/select';
	import type { BudgetCategory } from '#lib/types/budget.ts';
	import Icon from './Icon.svelte';

	interface Props {
		categories: BudgetCategory[];
		/** The chosen category's name */
		value: string;
		label?: string;
	}

	let { categories, value = $bindable(), label = 'Category' }: Props = $props();

	const items = $derived(categories.map((c) => ({ value: c.name, label: c.name })));
	const color = $derived(categories.find((c) => c.name === value)?.color);
</script>

{#snippet dot(background: string | undefined)}
	<span
		class="size-3 shrink-0 rounded-full ring-1 ring-black/10 ring-inset"
		style:background-color={background ?? 'var(--color-base-300)'}
		aria-hidden="true"
	></span>
{/snippet}

<div class="flex w-full flex-col gap-1.5">
	<Select
		{items}
		required
		value={value || null}
		onValueChange={(next) => next && (value = next)}
		placeholder="Choose a category"
	>
		<SelectLabel class="text-sm font-medium text-base-content/80">{label}</SelectLabel>
		<SelectTrigger
			class="input w-full cursor-pointer justify-start gap-2.5 text-start data-placeholder:text-base-content/65"
		>
			{@render dot(color)}
			<SelectValue class="min-w-0 flex-1 truncate" />
			<Icon name="chevron-down" class="size-4 text-base-content/65" />
		</SelectTrigger>
		<SelectContent
			sideOffset={6}
			class="max-h-(--available-height) w-(--anchor-width) overflow-y-auto popup p-1.5"
		>
			{#each categories as category (category.name)}
				<SelectItem value={category.name} class="popup-item data-selected:font-semibold">
					{@render dot(category.color)}
					<span class="min-w-0 flex-1 truncate">{category.name}</span>
					<SelectItemIndicator class="text-brand">
						<Icon name="check" class="size-4" />
					</SelectItemIndicator>
				</SelectItem>
			{/each}
		</SelectContent>
	</Select>
</div>
