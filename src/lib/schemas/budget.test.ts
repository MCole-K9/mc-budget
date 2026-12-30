import { describe, it, expect } from 'vitest';
import { BudgetCategoriesSchema } from './budget';

const split = (...percentages: number[]) =>
	percentages.map((percentage, i) => ({ name: `C${i}`, percentage, color: '#000000' }));

describe('BudgetCategoriesSchema', () => {
	it.each([[[100]], [[33.33, 33.33, 33.34]], [[33.3, 33.3, 33.4]]])('accepts %j', (p) => {
		expect(BudgetCategoriesSchema.safeParse(split(...p)).success).toBe(true);
	});

	it.each([[[99.995]], [[50, 50.005]]])('rejects %j', (p) => {
		expect(BudgetCategoriesSchema.safeParse(split(...p)).success).toBe(false);
	});
});
