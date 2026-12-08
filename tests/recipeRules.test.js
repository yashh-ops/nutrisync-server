import { describe, expect, it } from 'vitest';
import { addDaysKey, diffDaysKey, planDates } from '../utils/dateKeys.js';
import { buildShoppingList, calculateRecipeNutrition, plannedNutrition, scaleQuantity, toRecipeDetail } from '../services/recipeService.js';

const roti = { _id: 'f-roti', name: 'Roti', baseUnit: 'g', category: { name: 'Grains & Breads' }, nutrition: { calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 } };
const paneer = { _id: 'f-paneer', name: 'Paneer', baseUnit: 'g', category: { name: 'Dairy & Eggs' }, nutrition: { calories: 290, proteinG: 18, carbsG: 3.5, fatG: 22, fiberG: 0 } };
const apple = { _id: 'f-apple', name: 'Apple', baseUnit: 'g', category: { name: 'Fruits' }, nutrition: { calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 } }; // fibre unknown

const recipe = (servings, parts) => ({
  _id: `r${servings}`, name: 'Test', servings,
  ingredients: parts.map(([food, quantity], i) => ({ _id: `i${i}`, food, quantity })),
  prepMinutes: 10, cookMinutes: 20, steps: ['Cook.'], mealTypes: ['lunch'], dietTags: [], cuisine: 'indian',
});

// Hand calculation: roti 80 g = 240 kcal, P 7.2, C 44.8, F 2.8, fibre 4; paneer 120 g = 348 kcal, P 21.6, C 4.2, F 26.4, fibre 0.
// Total 588 kcal, P 28.8, C 49, F 29.2, fibre 4. For 2 servings: 294 kcal, P 14.4, C 24.5, F 14.6, fibre 2.
const lunch = recipe(2, [[roti, 80], [paneer, 120]]);

describe('calculateRecipeNutrition', () => {
  it('matches the hand calculation', () => {
    const result = calculateRecipeNutrition(lunch.ingredients, 2);
    expect(result.perServing).toEqual({ calories: 294, proteinG: 14.4, carbsG: 24.5, fatG: 14.6, fiberG: 2 });
    expect(result.total).toEqual({ calories: 588, proteinG: 28.8, carbsG: 49, fatG: 29.2, fiberG: 4 });
    expect(result.fiberKnown).toBe(true);
  });

  it('leaves fibre out entirely when any ingredient does not know it', () => {
    const result = calculateRecipeNutrition([...lunch.ingredients, { food: apple, quantity: 100 }], 2);
    expect(result.fiberKnown).toBe(false);
    expect(result.perServing).not.toHaveProperty('fiberG');
    expect(result.perServing.calories).toBe(Math.round((588 + 52) / 2));
  });
});

describe('scaling', () => {
  it('scales ingredient amounts proportionally but keeps per-serving nutrition', () => {
    expect(scaleQuantity(80, 2, 4)).toBe(160);
    expect(scaleQuantity(100, 3, 1)).toBe(33.3);
    const detail = toRecipeDetail(lunch, 4);
    expect(detail.ingredients.map((i) => i.quantity)).toEqual([160, 240]);
    expect(detail.nutritionPerServing.calories).toBe(294);
    expect(detail.nutritionTotal.calories).toBe(1176);
    expect(detail.totalMinutes).toBe(30);
  });

  it('works out what a planned item contributes', () => {
    expect(plannedNutrition(lunch, 1.5).calories).toBe(441);
  });
});

describe('buildShoppingList', () => {
  it('scales each recipe to the planned servings and adds identical foods together', () => {
    const other = recipe(1, [[roti, 40]]);
    const list = buildShoppingList([{ recipe: lunch, servings: 4 }, { recipe: other, servings: 1 }]);
    // lunch x2: roti 160 + paneer 240; other: roti 40 -> roti 200, paneer 240
    expect(list).toEqual([
      { foodId: 'f-paneer', name: 'Paneer', category: 'Dairy & Eggs', unit: 'g', quantity: 240 },
      { foodId: 'f-roti', name: 'Roti', category: 'Grains & Breads', unit: 'g', quantity: 200 },
    ]);
  });

  it('returns an empty list for no items', () => {
    expect(buildShoppingList([])).toEqual([]);
  });
});

describe('date helpers', () => {
  it('adds days across month ends and builds a 7-day plan', () => {
    expect(addDaysKey('2026-01-30', 3)).toBe('2026-02-02');
    expect(addDaysKey('2026-03-01', -1)).toBe('2026-02-28');
    expect(planDates('2026-03-09')).toEqual(['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15']);
    expect(diffDaysKey('2026-03-10', '2026-03-03')).toBe(7);
  });
});

// ---- seed data ----
import { foods as seedFoods } from '../scripts/data/foods.js';
import { recipes as seedRecipes } from '../scripts/data/recipes.js';
import { calculateRecipeNutrition as calc } from '../services/recipeService.js';
import { MEAL_TYPES } from '../config/userOptions.js';
import { slugify } from '../utils/slugify.js';

describe('sample recipe data', () => {
  const bySlug = new Map(seedFoods.map((f) => [slugify(f.name), f]));

  it('only uses foods that exist in the sample foods, with sensible fields', () => {
    for (const recipe of seedRecipes) {
      expect(recipe.mealTypes.every((m) => MEAL_TYPES.includes(m)), recipe.name).toBe(true);
      expect(recipe.steps.length, recipe.name).toBeGreaterThan(0);
      for (const ingredient of recipe.ingredients) expect(bySlug.has(ingredient.food), `${recipe.name}: ${ingredient.food}`).toBe(true);
    }
    expect(new Set(seedRecipes.map((r) => slugify(r.name))).size).toBe(seedRecipes.length);
  });

  it('produces believable per-serving calories (100 to 900)', () => {
    for (const recipe of seedRecipes) {
      const ingredients = recipe.ingredients.map((i) => ({ food: bySlug.get(i.food), quantity: i.quantity }));
      const { perServing } = calc(ingredients, recipe.servings);
      expect(perServing.calories, recipe.name).toBeGreaterThan(100);
      expect(perServing.calories, recipe.name).toBeLessThan(900);
    }
  });
});
