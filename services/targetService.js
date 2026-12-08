import NutritionTarget from '../models/NutritionTarget.js';
import AppError from '../utils/AppError.js';
import { calculateTargets } from './nutritionCalculator.js';

// Dates are plain "YYYY-MM-DD" strings so time zones cannot shift a day.
// Without a hint the server uses its UTC date (see resolveToday).
export const todayKey = () => new Date().toISOString().slice(0, 10);

// The browser may send its own local date ("today") so targets line up with the user's calendar.
// It must be within one day of the server's UTC date, which stops people from back-dating history.
export function resolveToday(hint) {
  const serverToday = todayKey();
  if (!hint) return serverToday;
  const diffDays = Math.abs(Date.parse(`${hint}T00:00:00Z`) - Date.parse(`${serverToday}T00:00:00Z`)) / 86400000;
  if (diffDays > 1) throw new AppError(422, 'The date is too far from today.', 'INVALID_DATE');
  return hint;
}

export const latestTargetOn = (userId, dateKey) =>
  NutritionTarget.findOne({ user: userId, effectiveFrom: { $lte: dateKey } }).sort({ effectiveFrom: -1 });

const NUMBER_FIELDS = ['calories', 'proteinG', 'carbsG', 'fatG', 'fiberG'];
const sameNumbers = (a, b) => NUMBER_FIELDS.every((field) => a[field] === b[field]);

// Recalculates the user's target from their profile and stores a new dated snapshot when something changed.
// - A target the user typed in (manual) is kept unless force is true.
// - If the profile is incomplete the old target stays and the reason is returned.
// Returns { status: 'calculated' | 'unchanged' | 'manual_kept' | 'unavailable', target?, reason?, missing?, message? }
export async function refreshCalculatedTarget(user, { force = false, dateKey = todayKey() } = {}) {
  const latest = await latestTargetOn(user._id, dateKey);
  if (!force && latest?.source === 'manual') return { status: 'manual_kept', target: latest };

  const profile = user.toObject().profile ?? {};
  const result = calculateTargets(profile, dateKey);
  if (!result.ok) {
    return { status: 'unavailable', reason: result.reason, missing: result.missing, message: result.message };
  }

  if (!force && latest?.source === 'calculated' && sameNumbers(latest, result.targets)) {
    return { status: 'unchanged', target: latest };
  }

  const target = await NutritionTarget.findOneAndUpdate(
    { user: user._id, effectiveFrom: dateKey },
    { $set: { source: 'calculated', ...result.targets, basis: result.basis, inputs: result.inputs, assumptions: result.assumptions } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return { status: 'calculated', target };
}
