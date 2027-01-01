<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import {
		Dialog,
		DialogBackdrop,
		DialogClose,
		DialogContent,
		DialogDescription,
		DialogTitle
	} from '@ui-sdk/svelte/dialog';
	import Icon from './Icon.svelte';

	interface Props {
		open: boolean;
		title?: string;
		/** Small text under the title */
		description?: string;
		/** Selector of the field to start in. Ignored on touch screens, where it would open the keyboard */
		focus?: string;
		class?: ClassValue;
		children: Snippet;
		actions?: Snippet;
		onclose?: () => void;
	}

	let {
		open = $bindable(),
		title,
		description,
		focus,
		class: className,
		children,
		actions,
		onclose
	}: Props = $props();

	const initialFocus = $derived(
		open && focus && !matchMedia('(pointer: coarse)').matches ? focus : 'auto'
	);

	function handleOpenChange(next: boolean) {
		if (next) return;
		open = false;
		onclose?.();
	}
</script>

<!-- A centered dialog, or on small touch screens a sheet that can be swiped down -->
<Dialog {open} onOpenChange={handleOpenChange} presentation="auto">
	<DialogBackdrop class="dialog-backdrop" />
	<DialogContent {initialFocus} class={['dialog-panel', className]}>
		<div class="dialog-handle" aria-hidden="true"></div>
		<div class="mb-4 pr-8">
			{#if title}
				<DialogTitle class="text-lg font-semibold">{title}</DialogTitle>
			{/if}
			{#if description}
				<DialogDescription class="mt-0.5 text-sm text-base-content/65">
					{description}
				</DialogDescription>
			{/if}
		</div>
		{@render children()}
		{#if actions}
			<div class="modal-action">
				{@render actions()}
			</div>
		{/if}
		<!-- Last, so a dialog opens with its first field or button focused instead of this one -->
		<DialogClose class="btn absolute top-5 right-4 btn-circle btn-ghost btn-sm" aria-label="Close">
			<Icon name="x" class="size-4" />
		</DialogClose>
	</DialogContent>
</Dialog>
