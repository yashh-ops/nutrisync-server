import { describe, expect, it } from 'vitest';
import { categories, foods } from '../scripts/data/foods.js';
import { calculateNutrition, resolveQuantity } from '../services/foodService.js';
import { nutritionProblems } from '../services/foodRules.js';
import { escapeRegex, slugify } from '../utils/slugify.js';

const roti = {
  baseUnit: 'g',
  nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 },
  servings: [{ _id: 'abc123', label: '1 medium roti', amount: 40 }],
};

describe('nutritionProblems', () => {
  it('accepts consistent values', () => {
    expect(nutritionProblems(roti.nutrition)).toEqual([]);
  });

  it('catches calories that do not match the macros', () => {
    expect(nutritionProblems({ calories: 50, proteinG: 20, carbsG: 30, fatG: 10 }).join(' ')).toMatch(/do not match/);
  });

  it('catches impossible totals', () => {
    expect(nutritionProblems({ calories: 600, proteinG: 60, carbsG: 40, fatG: 20 }).join(' ')).toMatch(/cannot exceed 100/);
    expect(nutritionProblems({ calories: 100, proteinG: 0, carbsG: 20, fatG: 2, fiberG: 30 }).join(' ')).toMatch(/Fibre/);
    expect(nutritionProblems({ calories: 100, proteinG: 0, carbsG: 20, fatG: 2, sugarG: 30 }).join(' ')).toMatch(/Sugar/);
    expect(nutritionProblems({ calories: 100, proteinG: 0, carbsG: 20, fatG: 2, saturatedFatG: 5 }).join(' ')).toMatch(/Saturated/);
  });

  it('treats unknown optional values as fine', () => {
    expect(nutritionProblems({ calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 })).toEqual([]);
  });
});

describe('calculateNutrition', () => {
  it('scales per-100 values to the quantity (150 g = 1.5 x)', () => {
    expect(calculateNutrition(roti, 150)).toEqual({
      quantity: 150, unit: 'g', calories: 450, proteinG: 13.5, carbsG: 84, fatG: 5.3, fiberG: 7.5,
    });
  });

  it('omits optional values that are unknown instead of showing zero', () => {
    const result = calculateNutrition({ baseUnit: 'ml', nutrition: { calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 } }, 200);
    expect(result).not.toHaveProperty('fiberG');
    expect(result.unit).toBe('ml');
    expect(result.calories).toBe(104);
  });

  it('resolves servings and rejects unknown ones', () => {
    expect(resolveQuantity(roti, { servingId: 'abc123', count: 2 }).quantity).toBe(80);
    expect(resolveQuantity(roti, { quantity: 75 }).quantity).toBe(75);
    expect(() => resolveQuantity(roti, { servingId: 'nope', count: 1 })).toThrow(/serving/i);
  });
});

describe('helpers', () => {
  it('slugifies names', () => {
    expect(slugify('Paneer (Cottage Cheese)')).toBe('paneer-cottage-cheese');
    expect(slugify('  !!!  ')).toBe('');
    expect(slugify("Child's pose")).toBe('childs-pose');
  });

  it('escapes regex characters so search text is matched literally', () => {
    expect(new RegExp(escapeRegex('a.b(c')).test('a.b(c')).toBe(true);
    expect(new RegExp(escapeRegex('.*')).test('anything')).toBe(false);
  });
});

describe('seed data', () => {
  const categoryNames = new Set(categories.map((c) => c.name));

  it('every sample food passes the same checks as the admin panel', () => {
    for (const food of foods) expect(nutritionProblems(food.nutrition), food.name).toEqual([]);
  });

  it('has unique slugs, known categories and at least one serving each', () => {
    const slugs = foods.map((f) => slugify(f.name));
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const food of foods) {
      expect(categoryNames.has(food.category), food.name).toBe(true);
      expect(food.servings.length, food.name).toBeGreaterThan(0);
    }
  });

  it('covers Indian and international foods', () => {
    expect(foods.filter((f) => f.cuisine === 'indian').length).toBeGreaterThan(10);
    expect(foods.filter((f) => f.cuisine === 'international').length).toBeGreaterThan(10);
  });
});
