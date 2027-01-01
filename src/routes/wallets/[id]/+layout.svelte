<script lang="ts">
	import { page } from '$app/state';

	let { children } = $props();
</script>

<!-- The wallet page reads its id once, so going from one wallet straight to another needs a new page -->
{#key page.params.id}
	{@render children()}
{/key}
