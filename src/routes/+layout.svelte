<script lang="ts">
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import JumpTo from '#lib/components/JumpTo.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import QuickAdd from '#lib/components/QuickAdd.svelte';
	import Toaster from '#lib/components/Toaster.svelte';
	import { auth } from '#lib/stores/auth.svelte.ts';
	import { logout } from '#lib/auth.remote.ts';
	import { afterNavigate, beforeNavigate, goto, refreshAll, replaceState } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { navigating, page, updated } from '$app/state';
	import {
		Menu,
		MenuContent,
		MenuGroup,
		MenuGroupLabel,
		MenuItem,
		MenuSeparator,
		MenuTrigger
	} from '@ui-sdk/svelte/menu';
	import { toast } from '@ui-sdk/svelte/toast';

	let { data, children } = $props();

	$effect(() => {
		auth.setUser(data.user ?? null);
	});

	// SvelteKit can reuse query results from an earlier visit, so load new data at each page change
	afterNavigate(({ type, to }) => {
		if (type !== 'enter' && auth.user) refreshAll();
		// After a redirect from Back or Forward, such as to sign in, SvelteKit keeps the old address
		if (type === 'popstate' && to && to.url.pathname !== location.pathname) {
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- already a full address
			replaceState(to.url, {});
		}
	});

	// An installed app can stay open for weeks. Once a new release is detected, make the next page
	// change a full load, so the app doesn't keep running old code.
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	async function handleLogout() {
		await logout();
		auth.clear();
		// They can name a transaction and its amount
		toast.dismiss();
		await goto(resolve('/auth/login'));
	}

	type NavItem = { href: string; label: string; short: string; icon: IconName };

	const mainNav: NavItem[] = [
		{ href: resolve('/'), label: 'Overview', short: 'Home', icon: 'home' },
		{ href: resolve('/wallets'), label: 'Wallets', short: 'Wallets', icon: 'wallet' },
		{ href: resolve('/transactions'), label: 'Transactions', short: 'Activity', icon: 'list' },
		{ href: resolve('/recurring'), label: 'Recurring', short: 'Recurring', icon: 'repeat' },
		{ href: resolve('/reports'), label: 'Reports', short: 'Reports', icon: 'chart' }
	];

	const secondaryNav: NavItem[] = [
		{ href: resolve('/presets'), label: 'Budget presets', short: 'Presets', icon: 'layers' },
		{ href: resolve('/settings'), label: 'Settings', short: 'Settings', icon: 'settings' }
	];

	let jumpOpen = $state(false);
	let jumpKeys = $state('Ctrl K');
	$effect(() => {
		if (/mac|iphone|ipad/i.test(navigator.userAgent)) jumpKeys = '⌘ K';
	});

	function isActive(href: string): boolean {
		const path = page.url.pathname;
		if (href === resolve('/')) return path === href;
		return path === href || path.startsWith(`${href}/`);
	}

	// Before hydration the auth store is still loading, so fall back to the server's user
	// to render the right shell on the first paint
	const user = $derived(auth.isLoading ? data.user : auth.user);

	const initials = $derived(
		(user?.name || user?.email || '?')
			.split(/[\s@]+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part: string) => part[0]?.toUpperCase())
			.join('')
	);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>MC Budget</title>
</svelte:head>

<!-- eslint-disable svelte/no-navigation-without-resolve -- nav hrefs are built with resolve() above -->
{#snippet logo()}
	<a href={resolve('/')} class="flex items-center gap-2.5 font-semibold tracking-tight">
		<Logo class="size-8" />
		<span class="text-[1.05rem]">MC Budget</span>
	</a>
{/snippet}

{#snippet navLink(item: NavItem)}
	{const active = $derived(isActive(item.href))}
	<a
		href={item.href}
		aria-current={active ? 'page' : undefined}
		class={[
			'flex items-center gap-3 rounded-field px-3 py-2 text-sm font-medium transition-colors',
			active
				? 'bg-brand/10 text-brand'
				: 'text-base-content/65 hover:bg-base-200 hover:text-base-content'
		]}
	>
		<Icon name={item.icon} class="size-[18px]" />
		{item.label}
	</a>
{/snippet}

{#snippet userMenu(side: 'top' | 'bottom', align: 'start' | 'end')}
	<MenuContent {side} {align} sideOffset={8} class="w-60 popup p-1.5">
		<MenuGroup>
			<MenuGroupLabel class="block px-3 py-2">
				<span class="block truncate text-sm font-semibold">{user?.name}</span>
				<span class="block truncate text-xs text-base-content/65">{user?.email}</span>
			</MenuGroupLabel>
			{#each secondaryNav as item (item.href)}
				<MenuItem value={item.href} class="popup-item">
					{#snippet render({ props })}
						<a {...props} href={item.href}><Icon name={item.icon} class="size-4" />{item.label}</a>
					{/snippet}
				</MenuItem>
			{/each}
		</MenuGroup>
		<MenuSeparator class="my-1 h-px bg-base-300" />
		<MenuItem value="sign-out" class="popup-item text-error" onSelect={handleLogout}>
			<Icon name="logout" class="size-4" />Sign out
		</MenuItem>
	</MenuContent>
{/snippet}

{#if navigating.to || $effect.pending() > 0}
	<div class="load-bar" aria-hidden="true"></div>
{/if}

<Toaster />

{#if user}
	<JumpTo bind:open={jumpOpen} pages={[...mainNav, ...secondaryNav]} />

	<div class="min-h-dvh lg:pl-64">
		<!-- Desktop sidebar -->
		<aside
			class="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-base-300/70 bg-base-100 lg:flex"
		>
			<div class="flex h-16 items-center px-5">{@render logo()}</div>

			<div class="space-y-2 px-3 pt-1 pb-2">
				<svelte:boundary>
					<QuickAdd class="btn w-full btn-sm btn-primary" />
					{#snippet pending()}
						<div class="h-8"></div>
					{/snippet}
				</svelte:boundary>
				<button
					class="flex h-8 w-full items-center gap-2 rounded-field border border-base-300 px-3 text-sm text-base-content/65 transition-colors hover:border-brand/40 hover:text-base-content"
					onclick={() => (jumpOpen = true)}
				>
					<Icon name="search" class="size-4" />
					<span class="flex-1 text-left">Find</span>
					<kbd class="kbd kbd-xs">{jumpKeys}</kbd>
				</button>
			</div>

			<nav class="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2" aria-label="Main">
				{#each mainNav as item (item.href)}
					{@render navLink(item)}
				{/each}

				<p class="mt-6 mb-1 px-3 eyebrow">Manage</p>
				{#each secondaryNav as item (item.href)}
					{@render navLink(item)}
				{/each}

				<a href={resolve('/wallets/new')} class="btn mt-6 justify-start gap-3 btn-ghost btn-sm">
					<Icon name="plus" class="size-4" />
					New wallet
				</a>
			</nav>

			<div class="flex items-center gap-2 border-t border-base-300/70 p-3">
				<Menu>
					<MenuTrigger
						class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-field p-2 text-left transition-colors hover:bg-base-200"
					>
						<span
							class="grid size-9 shrink-0 place-items-center rounded-full bg-base-300 text-xs font-semibold"
						>
							{initials}
						</span>
						<span class="min-w-0">
							<span class="block truncate text-sm font-medium">{user?.name}</span>
							<span class="block truncate text-xs text-base-content/65">{user?.email}</span>
						</span>
					</MenuTrigger>
					{@render userMenu('top', 'start')}
				</Menu>
				<ThemeToggle />
			</div>
		</aside>

		<!-- Mobile top bar -->
		<header
			class="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-base-300/70 bg-base-100/85 px-4 backdrop-blur lg:hidden"
		>
			{@render logo()}
			<div class="flex items-center gap-1">
				<button
					class="btn btn-circle btn-ghost btn-sm"
					aria-label="Find a page or wallet"
					onclick={() => (jumpOpen = true)}
				>
					<Icon name="search" class="size-[18px]" />
				</button>
				<ThemeToggle />
				<Menu>
					<MenuTrigger class="btn btn-circle btn-ghost btn-sm" aria-label="Account menu">
						<span
							class="grid size-8 place-items-center rounded-full bg-base-300 text-xs font-semibold"
						>
							{initials}
						</span>
					</MenuTrigger>
					{@render userMenu('bottom', 'end')}
				</Menu>
			</div>
		</header>

		<main class="mx-auto w-full max-w-5xl px-4 pt-6 pb-24 sm:px-6 lg:px-10 lg:pt-10 lg:pb-12">
			{@render children()}
		</main>

		<!-- Mobile bottom navigation -->
		<nav
			class="dock dock-sm z-30 border-t border-base-300/70 bg-base-100/95 backdrop-blur lg:hidden"
			aria-label="Main"
		>
			{#each mainNav as item (item.href)}
				{const active = $derived(isActive(item.href))}
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class={[active ? 'dock-active text-brand' : 'text-base-content/65']}
				>
					<Icon name={item.icon} class="size-5" />
					<span class="dock-label">{item.short}</span>
				</a>
			{/each}
			<!-- In the bar rather than floating above it, so it never covers the page -->
			<svelte:boundary>
				<QuickAdd dock side="top" class="text-base-content/65" />
				{#snippet pending()}<span></span>{/snippet}
			</svelte:boundary>
		</nav>
	</div>
{:else}
	<div
		class="logo-mark flex min-h-dvh flex-col [--mark-size:clamp(30.5rem,64.5vw,61rem)] [--mark-x:calc(var(--mark-size)*-0.25)] [--mark-y:calc(100svh-var(--mark-size)*0.8)]"
	>
		<header class="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
			{@render logo()}
			<div class="flex items-center gap-1 sm:gap-2">
				<ThemeToggle />
				<a href={resolve('/auth/login')} class="btn btn-ghost btn-sm">Sign in</a>
				<a href={resolve('/auth/register')} class="btn btn-sm btn-primary">Get started</a>
			</div>
		</header>
		<main class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
			{@render children()}
		</main>
	</div>
{/if}
