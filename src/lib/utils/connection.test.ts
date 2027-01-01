import { describe, expect, it, vi } from 'vitest';
import { submitOrKeepInput } from './connection';

function form(submit: () => Promise<boolean>) {
	const reset = vi.fn();
	return { submit, element: { reset } as unknown as HTMLFormElement, reset };
}

describe('submitOrKeepInput', () => {
	it('clears the form after a save', async () => {
		const saved = form(async () => true);
		expect(await submitOrKeepInput(saved)).toBe(true);
		expect(saved.reset).toHaveBeenCalledOnce();
	});

	it('keeps the input when the server rejects it', async () => {
		const rejected = form(async () => false);
		expect(await submitOrKeepInput(rejected)).toBe(true);
		expect(rejected.reset).not.toHaveBeenCalled();
	});

	it('keeps the input and reports a failed connection', async () => {
		const offline = form(() => Promise.reject(new TypeError('Failed to fetch')));
		expect(await submitOrKeepInput(offline)).toBe(false);
		expect(offline.reset).not.toHaveBeenCalled();
	});

	it('passes on every other error', async () => {
		await expect(submitOrKeepInput(form(() => Promise.reject(new Error('500'))))).rejects.toThrow(
			'500'
		);
	});
});
