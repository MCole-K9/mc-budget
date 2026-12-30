import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Streams a transaction's receipt. Receipts are protected files, so PocketBase needs a token. */
export const GET: RequestHandler = async ({ params, locals, fetch }) => {
	if (!locals.user) error(401, 'Not authenticated');
	const { pb } = locals;

	// The collection's view rule limits this to the signed-in user's transactions
	const transaction = await pb
		.collection('transactions')
		.getOne(params.id, { requestKey: null })
		.catch(() => error(404, 'Receipt not found'));
	if (!transaction.receipt) error(404, 'Receipt not found');

	const token = await pb.files.getToken({ requestKey: null });
	const file = await fetch(pb.files.getURL(transaction, transaction.receipt, { token }));
	if (!file.ok) error(404, 'Receipt not found');

	return new Response(file.body, {
		headers: {
			'content-type': file.headers.get('content-type') ?? 'application/octet-stream',
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
