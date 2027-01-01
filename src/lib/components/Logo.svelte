<script lang="ts">
	import type { ClassValue } from 'svelte/elements';

	let { class: className }: { class?: ClassValue } = $props();
</script>

<!-- The M wallet, the same drawing as the app icon. Decorative: the app's name is always next to it -->
<svg viewBox="0 0 512 512" class={['shrink-0', className]} aria-hidden="true">
	<rect width="512" height="512" rx="114" fill="#0B1F3A" />
	<g transform="translate(25.13 20.63) scale(0.9018)">
		<path
			fill="#FFFFFF"
			fill-rule="evenodd"
			d="M385.66 210.34A8 8 0 0 1 391.31 208L410.44 208A21.56 21.56 0 0 1 432 229.56L432 281A5 5 0 0 1 427 286L403.64 286A17.64 17.64 0 0 0 386 303.64L386 304.36A17.64 17.64 0 0 0 403.64 322L427 322A5 5 0 0 1 432 327L432 384A40 40 0 0 1 392 424L354 424A8 8 0 0 1 346 416L346 347.31A8 8 0 0 0 332.34 341.66L261.66 412.34A8 8 0 0 1 250.34 412.34L179.66 341.66A8 8 0 0 0 166 347.31L166 416A8 8 0 0 1 158 424L120 424A40 40 0 0 1 80 384L80 229.56A21.56 21.56 0 0 1 101.56 208L120.69 208A8 8 0 0 1 126.34 210.34L251.76 335.76A6 6 0 0 0 260.24 335.76Z"
		/>
		<path
			fill="#00C2FF"
			fill-rule="evenodd"
			d="M102 169.54A22.54 22.54 0 0 1 124.54 147L387.46 147A22.54 22.54 0 0 1 410 169.54L410 187A6 6 0 0 1 404 193L384.27 193A6 6 0 0 0 380.03 194.76L260.24 314.54A6 6 0 0 1 251.76 314.54L131.97 194.76A6 6 0 0 0 127.73 193L108 193A6 6 0 0 1 102 187Z"
		/>
		<path
			fill="#3D8BFF"
			fill-rule="evenodd"
			d="M124 114.66A16.66 16.66 0 0 1 140.66 98L371.34 98A16.66 16.66 0 0 1 388 114.66L388 126A6 6 0 0 1 382 132L130 132A6 6 0 0 1 124 126Z"
		/>
	</g>
</svg>
