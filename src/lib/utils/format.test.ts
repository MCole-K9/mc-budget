import { describe, it, expect } from 'vitest';
import { roundMoney } from './format';

describe('roundMoney', () => {
	it('rounds to the unit each currency is shown in', () => {
		expect(roundMoney(1623.991, 'JPY')).toBe(1624);
		expect(roundMoney(10.375, 'USD')).toBe(10.38);
	});
});
