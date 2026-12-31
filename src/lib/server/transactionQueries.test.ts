import { describe, it, expect } from 'vitest';
import PocketBase from 'pocketbase';
import { transactionFilter } from './transactionQueries';

const pb = new PocketBase('http://localhost');

describe('transactionFilter', () => {
	it('combines the wallet and an inclusive date range', () => {
		expect(
			transactionFilter(pb, { walletId: 'w1', startDate: '2026-10-01', endDate: '2026-10-31' })
		).toBe('wallet = "w1" && date >= "2026-10-01" && date <= "2026-10-31 23:59:59.999Z"');
		expect(transactionFilter(pb, {})).toBe('');
	});

	it('keeps quotes in a value from changing the filter', () => {
		expect(transactionFilter(pb, { walletId: 'x" || id != "' })).toBe(
			'wallet = "x\\" || id != \\""'
		);
	});
});
