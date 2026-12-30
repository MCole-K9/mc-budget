import { describe, it, expect } from 'vitest';
import { roundMoney } from './format';

describe('roundMoney', () => {
	it('rounds to the unit each currency is shown in', () => {
		expect(roundMoney(1623.991, 'JPY')).toBe(1624);
	});

	it('rounds halves away from zero, so an expense and its amount agree', () => {
		expect(roundMoney(1.005, 'USD')).toBe(1.01);
		expect(roundMoney(1.5, 'JPY')).toBe(2);
		expect(roundMoney(-1.5, 'JPY')).toBe(-2);
	});
});
