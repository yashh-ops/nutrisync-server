import NutritionTarget from '../models/NutritionTarget.js';
import { DISCLAIMER, calculateTargets } from '../services/nutritionCalculator.js';
import { latestTargetOn, refreshCalculatedTarget, resolveToday, todayKey } from '../services/targetService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

// The target that applied on a date (default today). If none exists yet, says what is missing.
export const getCurrent = asyncHandler(async (req, res) => {
  const date = req.query.date ?? todayKey();
  const target = await latestTargetOn(req.user._id, date);

  if (target) {
    return sendSuccess(res, { date, target, isEstimate: target.source === 'calculated', disclaimer: DISCLAIMER });
  }

  const result = calculateTargets(req.user.toObject().profile ?? {}, date);
  const availability = result.ok
    ? { status: 'ready_to_calculate' }
    : { status: 'unavailable', reason: result.reason, missing: result.missing, message: result.message };
  sendSuccess(res, { date, target: null, availability, disclaimer: DISCLAIMER });
});

export const listHistory = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    NutritionTarget.find(filter).sort({ effectiveFrom: -1 }).skip((page - 1) * limit).limit(limit),
    NutritionTarget.countDocuments(filter),
  ]);
  sendPaginated(res, items, { page, limit, total });
});

// The user chooses their own numbers. Stored as "manual" and never overwritten by profile edits.
export const setManual = asyncHandler(async (req, res) => {
  const { today, ...numbers } = req.body;
  const target = await NutritionTarget.findOneAndUpdate(
    { user: req.user._id, effectiveFrom: resolveToday(today) },
    {
      $set: { source: 'manual', ...numbers },
      $unset: { basis: '', inputs: '', assumptions: '' },
    },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
  );
  sendSuccess(res, { target, isEstimate: false, disclaimer: DISCLAIMER }, 'Target saved');
});

// Goes back to the calculated target (replaces a manual one).
export const recalculate = asyncHandler(async (req, res) => {
  const result = await refreshCalculatedTarget(req.user, { force: true, dateKey: resolveToday(req.body.today) });
  if (result.status === 'unavailable') {
    throw new AppError(422, result.message || 'Complete your profile to calculate targets.', 'PROFILE_INCOMPLETE', {
      reason: result.reason,
      missing: result.missing,
    });
  }
  sendSuccess(res, { target: result.target, isEstimate: true, disclaimer: DISCLAIMER }, 'Target recalculated');
});
