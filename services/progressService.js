import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import NutritionTarget from '../models/NutritionTarget.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { dayTotals } from './workoutMetrics.js';

const round1 = (n) => Math.round(n * 10) / 10;

// Per-day facts for a date range, taken from saved records only. Days without records are simply not in the maps.
export async function loadDaily(userId, from, to) {
  const match = { $match: { user: userId, date: { $gte: from, $lte: to } } };
  const [meals, water, sessions] = await Promise.all([
    MealLog.aggregate([match, { $group: { _id: '$date', calories: { $sum: '$nutrition.calories' }, proteinG: { $sum: '$nutrition.proteinG' } } }]),
    HydrationLog.aggregate([match, { $group: { _id: '$date', ml: { $sum: '$amountMl' } } }]),
    WorkoutSession.find({ user: userId, status: 'completed', date: { $gte: from, $lte: to } }).limit(1000),
  ]);
  return {
    mealDays: new Map(meals.map((m) => [m._id, { calories: Math.round(m.calories), proteinG: round1(m.proteinG) }])),
    waterDays: new Map(water.map((w) => [w._id, w.ml])),
    workoutDays: new Map(dayTotals(sessions).map((d) => [d.date, d])),
  };
}

// The user's calorie target history up to a date (small: one row per change).
export const loadNutritionTargets = (userId, to) =>
  NutritionTarget.find({ user: userId, effectiveFrom: { $lte: to } }).sort({ effectiveFrom: -1 }).limit(400).lean();
