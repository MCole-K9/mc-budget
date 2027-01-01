<script lang="ts">
	import {
		PasswordInput,
		PasswordInputControl,
		PasswordInputToggle
	} from '@ui-sdk/svelte/password-input';
	import Icon from './Icon.svelte';

	interface Props {
		id: string;
		label: string;
		/** The form field name */
		name: string;
		autocomplete: 'current-password' | 'new-password';
		placeholder?: string;
		/** Messages to show under the field */
		issues?: { message: string }[];
	}

	let { id, label, name, autocomplete, placeholder, issues = [] }: Props = $props();

	const errorId = $derived(`${id}-error`);
</script>

<div class="space-y-1.5">
	<label class="text-sm font-medium text-base-content/80" for={id}>{label}</label>
	<PasswordInput
		{name}
		autoComplete={autocomplete}
		class={['input w-full pr-1', issues.length && 'input-error']}
	>
		<PasswordInputControl
			{id}
			{placeholder}
			aria-invalid={issues.length ? 'true' : undefined}
			aria-describedby={issues.length ? errorId : undefined}
		/>
		<PasswordInputToggle
			class="btn btn-square text-base-content/65 btn-ghost btn-sm"
			aria-label="Show password"
		>
			{#snippet children(state)}
				<Icon name={state.visible ? 'eye-off' : 'eye'} class="size-4" />
			{/snippet}
		</PasswordInputToggle>
	</PasswordInput>
	{#if issues.length}
		<div id={errorId}>
			{#each issues as issue (issue.message)}
				<p class="text-xs text-error">{issue.message}</p>
			{/each}
		</div>
	{/if}
</div>
