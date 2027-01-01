import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: false }));
vi.mock('$app/env/public', () => ({ PUBLIC_POCKETBASE_URL: 'http://127.0.0.1:1' }));
// As in a real request, where resolve() returns a path relative to the page
vi.mock('$app/paths', () => ({ resolve: (path: string) => `.${path}` }));
vi.mock('#lib/server/settings.ts', () => ({ getPrivateInstance: async () => false }));

const { handle } = await import('./hooks.server');

const forged = JSON.stringify({ token: '', record: { id: 'forged', admin: true } });

function request(during: (locals: App.Locals) => void, isRemoteRequest = true) {
	const event = {
		request: new Request('http://localhost/_app/remote/x/y', {
			headers: { cookie: `pb_auth=${encodeURIComponent(forged)}` }
		}),
		url: new URL('http://localhost/'),
		route: { id: '/' },
		locals: {} as App.Locals,
		isDataRequest: false,
		isRemoteRequest
	};
	const resolve = async () => {
		during(event.locals);
		return new Response();
	};
	return handle({ event, resolve } as unknown as Parameters<typeof handle>[0]);
}

describe('session cookie', () => {
	it('drops a user record that comes without a valid token', async () => {
		let record: unknown = 'not called';
		await request((locals) => (record = locals.pb.authStore.record));
		expect(record).toBeNull();
	});

	it('is written by a remote request only when that request changes the session', async () => {
		expect((await request(() => {})).headers.has('set-cookie')).toBe(false);
		const signOut = await request((locals) => locals.pb.authStore.clear());
		expect(signOut.headers.has('set-cookie')).toBe(true);
	});
});

describe('sign-in check', () => {
	function visit(routeId: string, isRemoteRequest = false) {
		const event = {
			request: new Request('http://localhost/'),
			url: new URL(`http://localhost${routeId}`),
			route: { id: routeId },
			locals: {} as App.Locals,
			isRemoteRequest
		};
		const resolve = async () => new Response('page');
		return handle({ event, resolve } as unknown as Parameters<typeof handle>[0]);
	}

	it.each(['/wallets', '/wallets/[id]', '/settings'])(
		'sends a signed-out visitor from %s to sign in',
		async (routeId) => {
			await expect(visit(routeId)).rejects.toMatchObject({
				status: 303,
				location: expect.stringMatching(/\/auth\/login$/)
			});
		}
	);

	it.each(['/', '/auth/login', '/auth/register'])('leaves %s open', async (routeId) => {
		expect((await visit(routeId)).status).toBe(200);
	});

	it('lets a remote function called from a protected page report the missing session', async () => {
		expect((await visit('/presets', true)).status).toBe(200);
	});
});

it('keeps pages out of the browser cache', async () => {
	const page = await request(() => {}, false);
	expect(page.headers.get('cache-control')).toBe('private, no-store');
});
