<script lang="ts">
	import type { ClassValue } from 'svelte/elements';

	interface Props {
		/** The formatted amount, e.g. "JMD 1,234,567.00" */
		value: string;
		/** Largest text size, used whenever the amount fits at that size */
		size?: string;
		/** An amount shown next to this one: both get the size that fits the longer of the two */
		pair?: string;
		class?: ClassValue;
	}

	let { value, size = '1.5rem', pair = '', class: className }: Props = $props();

	// The widest a character gets in the bold, tabular figures, as a share of the text size
	const CHARACTER_WIDTH = 0.62;
	const fitted = $derived(100 / (Math.max(value.length, pair.length) * CHARACTER_WIDTH));
</script>

<!-- One line that shrinks to the space it has, so a long amount is never cut off or spills out -->
<span class={['@container block min-w-0', className]} style:font-size={size}>
	<span
		class="block leading-tight tracking-tight whitespace-nowrap tabular-nums"
		style:font-size="min(1em, {fitted.toFixed(2)}cqi)"
	>
		{value}
	</span>
</span>
