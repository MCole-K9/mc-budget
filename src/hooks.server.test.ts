import { describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ dev: false }));
vi.mock('$app/env/public', () => ({ PUBLIC_POCKETBASE_URL: 'http://127.0.0.1:1' }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock('#lib/server/settings.ts', () => ({ getPrivateInstance: async () => false }));

const { handle } = await import('./hooks.server');

const forged = JSON.stringify({ token: '', record: { id: 'forged', admin: true } });

function request(during: (locals: App.Locals) => void, isRemoteRequest = true) {
	const event = {
		request: new Request('http://localhost/_app/remote/x/y', {
			headers: { cookie: `pb_auth=${encodeURIComponent(forged)}` }
		}),
		url: new URL('http://localhost/'),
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

it('keeps pages out of the browser cache', async () => {
	const page = await request(() => {}, false);
	expect(page.headers.get('cache-control')).toBe('private, no-store');
});
