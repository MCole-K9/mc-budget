<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import SegmentedControl from './SegmentedControl.svelte';

	interface Props {
		periods: { value: string; label: string }[];
		/** Selected period; a value not in `periods` leaves every tab unselected */
		value: string;
		onselect: (value: string) => void;
		startDate: string;
		endDate: string;
		ondateschange: (range: { startDate: string; endDate: string }) => void;
		/** Show the start/end date inputs (defaults to the 'custom' period) */
		showDates?: boolean;
		/** Controls beside the period tabs */
		actions?: Snippet;
		/** Content between the tabs and the date inputs */
		children?: Snippet;
	}

	let {
		periods,
		value,
		onselect,
		startDate,
		endDate,
		ondateschange,
		showDates,
		actions,
		children
	}: Props = $props();

	// Not a prop default: defaults are computed once and wouldn't follow `value`
	const datesVisible = $derived(showDates ?? value === 'custom');

	let scroller = $state<HTMLElement>();
	let overflows = $state(false);
	let moreBefore = $state(false);
	let moreAfter = $state(false);

	function measure() {
		if (!scroller) return;
		const end = scroller.scrollWidth - scroller.clientWidth;
		moreBefore = scroller.scrollLeft > 1;
		moreAfter = scroller.scrollLeft < end - 1;
	}

	/** Shows the arrows only when the periods don't all fit, and keeps the selected one in view */
	function watchWidth(node: HTMLElement) {
		const row = node.parentElement!;
		const observer = new ResizeObserver(() => {
			// Compare with the whole row: the arrows themselves take up some of the scroller's room
			overflows = node.scrollWidth > row.clientWidth;
			tick().then(() => {
				const item = node.querySelector<HTMLElement>('[aria-checked="true"], [data-checked]');
				if (item) {
					const box = item.getBoundingClientRect();
					const view = node.getBoundingClientRect();
					if (box.left < view.left || box.right > view.right)
						node.scrollLeft += box.left + box.width / 2 - (view.left + view.width / 2);
				}
				measure();
			});
		});
		observer.observe(row);
		if (node.firstElementChild) observer.observe(node.firstElementChild);
		return () => observer.disconnect();
	}

	function scrollPeriods(direction: 1 | -1) {
		scroller?.scrollBy({
			left: direction * scroller.clientWidth * 0.7,
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
		});
	}
</script>

<!-- Arrow keys already move through the periods, so the arrows stay out of the tab order -->
{#snippet arrow(direction: 1 | -1, enabled: boolean)}
	<button
		type="button"
		tabindex="-1"
		aria-hidden="true"
		disabled={!enabled}
		class={[
			'grid w-9 shrink-0 cursor-pointer place-items-center border-base-content/15 text-base-content transition-opacity hover:bg-base-300 disabled:cursor-default disabled:opacity-30',
			direction < 0 ? 'border-r' : 'border-l'
		]}
		onclick={() => scrollPeriods(direction)}
	>
		<Icon name={direction < 0 ? 'chevron-left' : 'chevron-right'} class="size-4" />
	</button>
{/snippet}

<div class="space-y-3">
	<div class="flex flex-wrap items-center gap-2">
		<!-- One row that scrolls inside itself when the periods don't fit, with an arrow at each end -->
		<div class="flex max-w-full min-w-0 overflow-hidden rounded-field bg-base-300/60">
			{#if overflows}
				{@render arrow(-1, moreBefore)}
			{/if}
			<div
				bind:this={scroller}
				data-scroll-x
				class="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
				onscroll={measure}
				{@attach watchWidth}
			>
				<SegmentedControl bare label="Period" options={periods} {value} onchange={onselect} />
			</div>
			{#if overflows}
				{@render arrow(1, moreAfter)}
			{/if}
		</div>
		{@render actions?.()}
	</div>

	{@render children?.()}

	{#if datesVisible}
		<div class="max-w-xl surface p-3">
			<div class="flex items-center gap-2">
				<input
					type="date"
					class="input input-sm min-w-0 flex-1"
					aria-label="Start date"
					value={startDate}
					oninput={(e) => ondateschange({ startDate: e.currentTarget.value, endDate })}
				/>
				<span class="shrink-0 text-sm text-base-content/65">to</span>
				<input
					type="date"
					class="input input-sm min-w-0 flex-1"
					aria-label="End date"
					value={endDate}
					oninput={(e) => ondateschange({ startDate, endDate: e.currentTarget.value })}
				/>
			</div>
		</div>
	{/if}
</div>
