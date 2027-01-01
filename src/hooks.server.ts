import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { resolve } from '$app/paths';
import { PUBLIC_POCKETBASE_URL } from '$app/env/public';
import PocketBase, { getTokenPayload } from 'pocketbase';
import { getPrivateInstance } from '#lib/server/settings.ts';

// Route ids, not paths: during a request resolve() returns a path relative to the page, such as
// './wallets', which never equals the pathname.
const guestOnlyRoutes = ['/auth/login', '/auth/register'];
const protectedRoutes = [
	'/wallets',
	'/presets',
	'/transactions',
	'/reports',
	'/recurring',
	'/settings'
];

function isProtectedRoute(routeId: string | null) {
	return protectedRoutes.some((route) => routeId === route || routeId?.startsWith(`${route}/`));
}

function isGuestOnlyRoute(routeId: string | null) {
	return routeId !== null && guestOnlyRoutes.includes(routeId);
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

	// A remote function call carries the route of the page that made it. It gets no redirect: the
	// browser would take that for a successful save. Instead, each remote function checks the session
	// itself or relies on PocketBase's access rules.
	const routeId = event.isRemoteRequest ? null : event.route.id;
	const isAuthenticated = !!event.locals.user;
	const isApproved = event.locals.user?.approved === true;

	// A valid PocketBase token alone is not enough to access the tenant. Clear
	// sessions for accounts that have not yet been approved by an administrator.
	if (isAuthenticated && !isApproved && (await getPrivateInstance())) {
		event.locals.pb.authStore.clear();
		event.locals.user = null;

		if (isProtectedRoute(routeId)) {
			redirect(303, `${resolve('/auth/login')}?approval=required`);
		}
	}

	if (!event.locals.user && isProtectedRoute(routeId)) {
		redirect(303, resolve('/auth/login'));
	}

	if (event.locals.user && isGuestOnlyRoute(routeId)) {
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
