<script lang="ts">
	import type { ChartConfiguration } from 'chart.js';
	import type { ClassValue } from 'svelte/elements';
	import { theme } from '#lib/stores/theme.svelte.ts';

	interface Props {
		/** Dataset colors can also be names of theme colors, like `--color-success` */
		config: ChartConfiguration;
		class?: ClassValue;
	}

	let { config, class: className }: Props = $props();
	let canvas = $state<HTMLCanvasElement | undefined>(undefined);

	// Read a theme color from the CSS custom properties daisyUI sets on <html>
	function cssColor(name: string, alpha = 1): string {
		const probe = document.createElement('span');
		probe.style.color = `color-mix(in oklab, var(${name}) ${alpha * 100}%, transparent)`;
		document.body.appendChild(probe);
		const value = getComputedStyle(probe).color;
		probe.remove();
		return value;
	}

	function withThemeColors(source: ChartConfiguration): ChartConfiguration {
		const color = (value: unknown) =>
			typeof value === 'string' && value.startsWith('--') ? cssColor(value) : value;
		const datasets = source.data.datasets.map((dataset) => ({
			...dataset,
			backgroundColor: color(dataset.backgroundColor),
			borderColor: color(dataset.borderColor)
		}));
		return { ...source, data: { ...source.data, datasets } } as ChartConfiguration;
	}

	$effect(() => {
		// Re-create the chart when the theme changes so text and gridlines stay legible
		void theme.current;
		// Read before the import: values first read inside the callback aren't tracked
		const currentConfig = config;
		if (!canvas) return;
		let chart: import('chart.js').Chart | undefined;
		let cancelled = false;
		import('chart.js/auto').then(({ Chart }) => {
			if (cancelled || !canvas) return;
			Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
			Chart.defaults.color = cssColor('--color-base-content', 0.7);
			Chart.defaults.borderColor = cssColor('--color-base-content', 0.08);
			chart = new Chart(canvas, withThemeColors(currentConfig));
		});
		return () => {
			cancelled = true;
			chart?.destroy();
		};
	});
</script>

<canvas bind:this={canvas} class={className}></canvas>
