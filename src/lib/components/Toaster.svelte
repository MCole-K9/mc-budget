<script lang="ts">
	import {
		Toast,
		ToastClose,
		ToastDescription,
		ToastRegion,
		ToastTitle
	} from '@ui-sdk/svelte/toast';
	import Icon from './Icon.svelte';
</script>

<!-- Short confirmations, called from anywhere with `toast.success(...)` of @ui-sdk/svelte/toast.
     At the top, so they never cover the phone navigation or the keyboard. -->
<ToastRegion side="top" align="center" class="toaster">
	{#snippet children(item)}
		<Toast class="toast-card">
			<Icon
				name={item.type === 'error' ? 'circle-x' : 'circle-check'}
				class={['size-5', item.type === 'error' ? 'text-error' : 'text-success']}
			/>
			<div class="min-w-0 flex-1">
				<ToastTitle class="text-sm font-semibold" />
				<ToastDescription class="truncate text-sm text-base-content/70" />
			</div>
			<ToastClose class="btn btn-circle btn-ghost btn-xs" aria-label="Dismiss">
				<Icon name="x" class="size-3.5" />
			</ToastClose>
		</Toast>
	{/snippet}
</ToastRegion>
