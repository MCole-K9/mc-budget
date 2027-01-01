import { self } from '$app/service-worker';
import { version } from '$app/env';
import { asset } from '$app/paths';

// The only thing stored on the device is the offline page. Pages, query results and receipts hold
// private money data and always come from the server: nothing stays behind after a sign-out, and
// nobody sees an old balance. Keep it that way when you change this file.
const CACHE_PREFIX = 'mc-budget-offline-';
const CACHE = CACHE_PREFIX + version;
const OFFLINE_PAGE = asset('offline.html');

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: 'reload' })))
			// Safe to take over at once, because no open page depends on this cache
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE))
			.then((old) => Promise.all(old.map((key) => caches.delete(key))))
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;

	event.respondWith(
		fetch(event.request).catch(
			async () => (await caches.match(OFFLINE_PAGE, { cacheName: CACHE })) ?? Response.error()
		)
	);
});
