import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { resolve } from '$app/paths';
import { PUBLIC_POCKETBASE_URL } from '$app/env/public';
import PocketBase, { getTokenPayload } from 'pocketbase';
import { getPrivateInstance } from '#lib/server/settings.ts';

const guestOnlyRoutes: string[] = [resolve('/auth/login'), resolve('/auth/register')];

function isProtectedRoute(pathname: string) {
	const walletsPath = resolve('/wallets');
	const presetsPath = resolve('/presets');
	const transactionsPath = resolve('/transactions');
	const reportsPath = resolve('/reports');
	const recurringPath = resolve('/recurring');
	const settingsPath = resolve('/settings');

	return (
		pathname === walletsPath ||
		pathname.startsWith(`${walletsPath}/`) ||
		pathname === presetsPath ||
		pathname.startsWith(`${presetsPath}/`) ||
		pathname === transactionsPath ||
		pathname.startsWith(`${transactionsPath}/`) ||
		pathname === reportsPath ||
		pathname.startsWith(`${reportsPath}/`) ||
		pathname === recurringPath ||
		pathname.startsWith(`${recurringPath}/`) ||
		pathname === settingsPath ||
		pathname.startsWith(`${settingsPath}/`)
	);
}

function isGuestOnlyRoute(pathname: string) {
	return guestOnlyRoutes.includes(pathname);
}

function secondsLeft(token: string) {
	return Number(getTokenPayload(token).exp ?? 0) - Date.now() / 1000;
}

export const handle: Handle = async ({ event, resolve: resolveRequest }) => {
	event.locals.pb = new PocketBase(PUBLIC_POCKETBASE_URL || 'http://127.0.0.1:8090');
	// This client lives for one request. A refresh timer would keep it in memory after the response.
	event.locals.pb.autoAuthRefresh(false);
	event.locals.pb.authStore.loadFromCookie(event.request.headers.get('cookie') ?? '');
	event.locals.user = null;
	let renewalDue = false;

	try {
		if (event.locals.pb.authStore.isValid) {
			const left = secondsLeft(event.locals.pb.authStore.token);
			await event.locals.pb.collection('users').authRefresh();
			renewalDue = left < secondsLeft(event.locals.pb.authStore.token) / 2;
			event.locals.user = event.locals.pb.authStore.record;
		} else {
			// The cookie also holds the user record, which anyone can forge. Never keep it unverified.
			event.locals.pb.authStore.clear();
		}
	} catch {
		event.locals.pb.authStore.clear();
	}

	const pathname = event.url.pathname;
	const isAuthenticated = !!event.locals.user;
	const isApproved = event.locals.user?.approved === true;

	// A valid PocketBase token alone is not enough to access the tenant. Clear
	// sessions for accounts that have not yet been approved by an administrator.
	if (isAuthenticated && !isApproved && (await getPrivateInstance())) {
		event.locals.pb.authStore.clear();
		event.locals.user = null;

		if (isProtectedRoute(pathname)) {
			redirect(303, `${resolve('/auth/login')}?approval=required`);
		}
	}

	if (!event.locals.user && isProtectedRoute(pathname)) {
		redirect(303, resolve('/auth/login'));
	}

	if (event.locals.user && isGuestOnlyRoute(pathname)) {
		redirect(303, resolve('/wallets'));
	}

	let authChanged = false;
	event.locals.pb.authStore.onChange(() => (authChanged = true));

	const response = await resolveRequest(event);

	// Background requests write the session cookie only when they change it (sign-in, sign-out) or
	// when half of its lifetime is over. If each one did, a request still in progress at sign-out
	// would sign the user in again.
	const isBackground = event.isDataRequest || event.isRemoteRequest;
	if (isBackground && !authChanged && !renewalDue) return response;

	// Pages hold private money data; keep them out of the browser's cache, also after a sign-out
	response.headers.set('cache-control', 'private, no-store');

	// httpOnly: true keeps the auth token out of client-side JS, reducing XSS token theft risk.
	// Note: PocketBase realtime/SSE subscriptions require httpOnly: false (JS must read the cookie
	// to authenticate the WebSocket). This app does not use realtime, so true is safe here.
	response.headers.set(
		'set-cookie',
		event.locals.pb.authStore.exportToCookie({ httpOnly: true, sameSite: 'Lax', secure: !dev })
	);

	return response;
};
