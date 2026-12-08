import { describe, expect, it } from 'vitest';
import { assertEntryDate, describeProgress, groupByMeal, per100Of, snapshotFor, sumNutrition } from '../services/mealService.js';

const entry = (mealType, nutrition) => ({ _id: Math.random().toString(16).slice(2), food: 'f1', mealType, date: '2026-03-10', foodName: 'x', baseUnit: 'g', quantity: 100, nutrition });

describe('snapshotFor / per100Of', () => {
  it('scales a per-100 snapshot to a quantity', () => {
    expect(snapshotFor({ calories: 300, proteinG: 9, carbsG: 56, fatG: 3.5, fiberG: 5 }, 'g', 80)).toEqual({
      calories: 240, proteinG: 7.2, carbsG: 44.8, fatG: 2.8, fiberG: 4,
    });
  });

  it('leaves fibre out when it is unknown, and keeps only the needed fields', () => {
    const food = { nutrition: { calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2, sugarG: 10, sodiumMg: 1 } };
    expect(per100Of(food)).toEqual({ calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 });
    expect(snapshotFor(per100Of(food), 'g', 200)).not.toHaveProperty('fiberG');
  });
});

describe('sumNutrition', () => {
  it('adds entries, rounding calories to whole numbers and the rest to 1 decimal', () => {
    const totals = sumNutrition([
      entry('breakfast', { calories: 240, proteinG: 7.2, carbsG: 44.8, fatG: 2.8, fiberG: 4 }),
      entry('lunch', { calories: 130, proteinG: 2.7, carbsG: 28, fatG: 0.3, fiberG: 0.4 }),
    ]);
    expect(totals).toEqual({ calories: 370, proteinG: 9.9, carbsG: 72.8, fatG: 3.1, fiberG: 4.4, entryCount: 2, entriesMissingFiber: 0 });
  });

  it('does not invent fibre: unknown entries are counted, not treated as zero', () => {
    const totals = sumNutrition([
      entry('snack', { calories: 52, proteinG: 0.3, carbsG: 14, fatG: 0.2 }),
      entry('snack', { calories: 100, proteinG: 1, carbsG: 20, fatG: 1, fiberG: 2 }),
    ]);
    expect(totals.fiberG).toBe(2);
    expect(totals.entriesMissingFiber).toBe(1);
  });

  it('returns zeros for an empty day without pretending anything was eaten', () => {
    expect(sumNutrition([])).toMatchObject({ calories: 0, entryCount: 0 });
  });

  it('avoids floating point drift (0.1 + 0.2)', () => {
    const totals = sumNutrition([entry('snack', { calories: 1, proteinG: 0.1, carbsG: 0, fatG: 0 }), entry('snack', { calories: 1, proteinG: 0.2, carbsG: 0, fatG: 0 })]);
    expect(totals.proteinG).toBe(0.3);
  });
});

describe('groupByMeal', () => {
  it('always returns all four meals and totals each one', () => {
    const meals = groupByMeal([entry('lunch', { calories: 500, proteinG: 20, carbsG: 60, fatG: 15 })]);
    expect(Object.keys(meals)).toEqual(['breakfast', 'lunch', 'dinner', 'snack']);
    expect(meals.breakfast.entries).toEqual([]);
    expect(meals.lunch.totals.calories).toBe(500);
    expect(meals.lunch.entries[0].mealType).toBe('lunch');
  });
});

describe('describeProgress', () => {
  const target = { calories: 2000, proteinG: 100, carbsG: 250, fatG: 60 };

  it('gives remaining and uncapped percentages', () => {
    const progress = describeProgress({ calories: 1500, proteinG: 120, carbsG: 100, fatG: 30 }, target);
    expect(progress.remaining).toEqual({ calories: 500, proteinG: -20, carbsG: 150, fatG: 30 });
    expect(progress.percent).toEqual({ calories: 75, proteinG: 120, carbsG: 40, fatG: 50 });
  });

  it('returns null when there is no target', () => {
    expect(describeProgress({ calories: 100 }, null)).toBeNull();
  });
});

describe('assertEntryDate', () => {
  const now = new Date('2026-06-15T12:00:00Z');
  it('allows today, yesterday and tomorrow', () => {
    expect(() => assertEntryDate('2026-06-15', now)).not.toThrow();
    expect(() => assertEntryDate('2026-06-14', now)).not.toThrow();
    expect(() => assertEntryDate('2026-06-16', now)).not.toThrow();
  });
  it('rejects dates far ahead or more than a year back', () => {
    expect(() => assertEntryDate('2026-06-20', now)).toThrow(/ahead/);
    expect(() => assertEntryDate('2024-01-01', now)).toThrow(/past year/);
  });
});
