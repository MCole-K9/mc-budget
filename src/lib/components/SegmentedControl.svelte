<script lang="ts">
	import type { ClassValue } from 'svelte/elements';
	import {
		SegmentedControl,
		SegmentedControlIndicator,
		SegmentedControlItem
	} from '@ui-sdk/svelte/segmented-control';

	interface Option {
		value: string;
		label: string;
		/** Text color for this option when selected (defaults to base content) */
		activeClass?: string;
	}

	interface Props {
		options: Option[];
		/** A value that isn't in `options` leaves every option unselected */
		value: string;
		onchange: (value: string) => void;
		/** Stretch options to equal widths across the full width */
		fill?: boolean;
		/** Leave out the track behind the options, when what is around them already draws one */
		bare?: boolean;
		/** Accessible name for the group */
		label?: string;
		class?: ClassValue;
	}

	let {
		options,
		value,
		onchange,
		fill = false,
		bare = false,
		label,
		class: className
	}: Props = $props();

	const checked = $derived(options.some((o) => o.value === value) ? value : null);

	/** Scrolls the row sideways, when it is wider than the screen, so the selected option is in view */
	function keepInView(selected: boolean) {
		return (node: HTMLElement) => {
			const scroller = node.closest<HTMLElement>('[data-scroll-x]');
			if (!selected || !scroller) return;
			const item = node.getBoundingClientRect();
			const view = scroller.getBoundingClientRect();
			scroller.scrollLeft += item.left + item.width / 2 - (view.left + view.width / 2);
		};
	}
</script>

<SegmentedControl
	value={checked}
	onValueChange={(next) => next && onchange(next)}
	aria-label={label}
	class={[
		'relative isolate gap-1 p-1',
		!bare && 'rounded-field bg-base-300/60',
		fill ? 'grid auto-cols-fr grid-flow-col' : 'inline-flex',
		className
	]}
>
	<SegmentedControlIndicator
		class="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-[calc(var(--radius-field)-2px)] bg-base-100 shadow-sm transition-[left,width] duration-200 ease-out not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none"
	/>
	{#each options as option (option.value)}
		{const selected = $derived(checked === option.value)}
		<SegmentedControlItem
			value={option.value}
			class={[
				'cursor-pointer rounded-[calc(var(--radius-field)-2px)] px-3 py-1.5 text-center text-sm font-medium whitespace-nowrap transition-colors outline-none has-focus-visible:ring-2 has-focus-visible:ring-brand focus-visible:ring-2 focus-visible:ring-brand',
				selected
					? (option.activeClass ?? 'text-base-content')
					: 'text-base-content/70 hover:text-base-content'
			]}
			{@attach keepInView(selected)}
		>
			{option.label}
		</SegmentedControlItem>
	{/each}
</SegmentedControl>
