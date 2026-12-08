import { MEAL_TYPES } from '../config/userOptions.js';
import AppError from '../utils/AppError.js';
import { calculateNutrition } from './foodService.js';

const round1 = (n) => Math.round(n * 10) / 10;
const NUTRIENTS = ['proteinG', 'carbsG', 'fatG'];

// Nutrient totals for a quantity, from a per-100 snapshot. Uses the same maths as the food screens.
export function snapshotFor(per100, baseUnit, quantity) {
  const result = calculateNutrition({ baseUnit, nutrition: per100 }, quantity);
  const snapshot = { calories: result.calories, proteinG: result.proteinG, carbsG: result.carbsG, fatG: result.fatG };
  if (result.fiberG !== undefined) snapshot.fiberG = result.fiberG;
  return snapshot;
}

// Keeps only the per-100 fields a meal entry needs.
export function per100Of(food) {
  const n = food.nutrition;
  const per100 = { calories: n.calories, proteinG: n.proteinG, carbsG: n.carbsG, fatG: n.fatG };
  if (n.fiberG !== undefined && n.fiberG !== null) per100.fiberG = n.fiberG;
  return per100;
}

// Daily total rules:
// - calories are whole numbers; other nutrients are summed from the entries' values and rounded to 1 decimal
// - fibre only counts entries where it is known; `entriesMissingFiber` says how many were left out
export function sumNutrition(entries) {
  const totals = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, entryCount: entries.length, entriesMissingFiber: 0 };
  for (const entry of entries) {
    const n = entry.nutrition;
    totals.calories += n.calories;
    for (const key of NUTRIENTS) totals[key] += n[key];
    if (n.fiberG === undefined || n.fiberG === null) totals.entriesMissingFiber += 1;
    else totals.fiberG += n.fiberG;
  }
  for (const key of [...NUTRIENTS, 'fiberG']) totals[key] = round1(totals[key]);
  totals.calories = Math.round(totals.calories);
  return totals;
}

export function toEntryResponse(entry) {
  return {
    id: String(entry._id),
    date: entry.date,
    mealType: entry.mealType,
    foodId: String(entry.food),
    foodName: entry.foodName,
    baseUnit: entry.baseUnit,
    quantity: entry.quantity,
    servingLabel: entry.servingLabel,
    servingAmount: entry.servingAmount,
    servingCount: entry.servingCount,
    nutrition: entry.nutrition,
  };
}

export function groupByMeal(entries) {
  const meals = {};
  for (const type of MEAL_TYPES) {
    const inMeal = entries.filter((e) => e.mealType === type);
    meals[type] = { entries: inMeal.map(toEntryResponse), totals: sumNutrition(inMeal) };
  }
  return meals;
}

// Progress rules (one place, so every screen agrees):
// remaining = target - eaten (negative when above the target; it is information, not a failure)
// percent   = round(eaten / target x 100), not capped (screens cap the bar, not the number)
export function describeProgress(totals, target) {
  if (!target) return null;
  const remaining = {};
  const percent = {};
  for (const key of ['calories', ...NUTRIENTS]) {
    remaining[key] = round1(target[key] - totals[key]);
    percent[key] = target[key] > 0 ? Math.round((totals[key] / target[key]) * 100) : null;
  }
  return { remaining, percent };
}

// Logging is allowed from a year back up to tomorrow (the extra day covers time zones).
export function assertEntryDate(dateKey, now = new Date()) {
  const dayMs = 86400000;
  const diffDays = (Date.parse(`${dateKey}T00:00:00Z`) - Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`)) / dayMs;
  if (diffDays > 1) throw new AppError(422, 'You cannot log meals more than a day ahead.', 'INVALID_DATE');
  if (diffDays < -365) throw new AppError(422, 'You can only log meals from the past year.', 'INVALID_DATE');
}

export const MAX_ENTRIES_PER_DAY = 200;
export const MAX_QUANTITY = 10000;
