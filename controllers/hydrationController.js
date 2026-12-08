import HydrationLog from '../models/HydrationLog.js';
import User from '../models/User.js';
import {
  MAX_DAY_TOTAL_ML, MAX_ENTRIES_PER_DAY, describeProgress, targetOn, toEntryResponse, withTarget,
} from '../services/hydrationService.js';
import { assertEntryDate } from '../services/mealService.js';
import { getSetting } from '../services/settingsService.js';
import { resolveToday, todayKey } from '../services/targetService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

// Every query includes the signed-in user's id, so nobody can see or change another user's drinks.
async function loadOwnEntry(req) {
  const entry = await HydrationLog.findOne({ _id: req.params.id, user: req.user._id });
  if (!entry) throw new AppError(404, 'Entry not found.', 'NOT_FOUND');
  return entry;
}

const dayTotal = async (userId, date) => {
  const [row] = await HydrationLog.aggregate([
    { $match: { user: userId, date } },
    { $group: { _id: null, total: { $sum: '$amountMl' } } },
  ]);
  return row?.total ?? 0;
};

export const getDay = asyncHandler(async (req, res) => {
  const date = req.query.date ?? todayKey();
  const entries = await HydrationLog.find({ user: req.user._id, date }).sort({ createdAt: 1 });
  const totalMl = entries.reduce((sum, e) => sum + e.amountMl, 0);
  const target = targetOn(req.user.hydrationTargets, date, await getSetting('defaultHydrationTargetMl'));
  sendSuccess(res, { date, entries: entries.map(toEntryResponse), totalMl, target, progress: describeProgress(totalMl, target.ml) });
});

export const addEntry = asyncHandler(async (req, res) => {
  const { date, amountMl } = req.body;
  assertEntryDate(date);
  if ((await HydrationLog.countDocuments({ user: req.user._id, date })) >= MAX_ENTRIES_PER_DAY) {
    throw new AppError(422, 'This day has too many entries.', 'DAY_FULL');
  }
  if ((await dayTotal(req.user._id, date)) + amountMl > MAX_DAY_TOTAL_ML) {
    throw new AppError(422, 'That would bring this day above a realistic total. Check the amount.', 'DAY_LIMIT');
  }
  const entry = await HydrationLog.create({ user: req.user._id, date, amountMl });
  sendSuccess(res, { entry: toEntryResponse(entry) }, 'Water logged', 201);
});

export const updateEntry = asyncHandler(async (req, res) => {
  const entry = await loadOwnEntry(req);
  const others = (await dayTotal(req.user._id, entry.date)) - entry.amountMl;
  if (others + req.body.amountMl > MAX_DAY_TOTAL_ML) {
    throw new AppError(422, 'That would bring this day above a realistic total. Check the amount.', 'DAY_LIMIT');
  }
  entry.amountMl = req.body.amountMl;
  await entry.save();
  sendSuccess(res, { entry: toEntryResponse(entry) }, 'Entry updated');
});

export const deleteEntry = asyncHandler(async (req, res) => {
  const entry = await loadOwnEntry(req);
  await entry.deleteOne();
  sendSuccess(res, {}, 'Entry removed');
});

// Sets the daily target from today onward. Earlier days keep the target that applied then.
export const setTarget = asyncHandler(async (req, res) => {
  const dateKey = resolveToday(req.body.today);
  const next = withTarget(req.user.hydrationTargets, dateKey, req.body.ml);
  await User.updateOne({ _id: req.user._id }, { $set: { hydrationTargets: next } });
  sendSuccess(res, { target: targetOn(next, dateKey, await getSetting('defaultHydrationTargetMl')) }, 'Daily target saved');
});

// Per-day totals for a range (max 62 days) plus the target that applied each day. Days with no entries are absent.
export const getSummary = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const rows = await HydrationLog.aggregate([
    { $match: { user: req.user._id, date: { $gte: from, $lte: to } } },
    { $group: { _id: '$date', totalMl: { $sum: '$amountMl' }, entryCount: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  const defaultMl = await getSetting('defaultHydrationTargetMl');
  const days = rows.map((r) => {
    const target = targetOn(req.user.hydrationTargets, r._id, defaultMl);
    return { date: r._id, totalMl: r.totalMl, entryCount: r.entryCount, targetMl: target.ml, percent: describeProgress(r.totalMl, target.ml).percent };
  });
  sendSuccess(res, { from, to, days });
});
