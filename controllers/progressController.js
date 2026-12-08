import ProgressMeasurement from '../models/ProgressMeasurement.js';
import { hydrationTargetFor } from '../services/progressHelpers.js';
import { assertEntryDate } from '../services/mealService.js';
import { loadDaily, loadNutritionTargets } from '../services/progressService.js';
import { buildOverview, monthRange, weekRange } from '../services/progressRules.js';
import { getSetting } from '../services/settingsService.js';
import { resolveToday } from '../services/targetService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

const present = (m) => ({ id: String(m._id), date: m.date, metric: m.metric, value: m.value });

// Logging a value for a metric on a day that already has one replaces it (one value per metric per day).
export const upsertMeasurement = asyncHandler(async (req, res) => {
  const { date, metric, value } = req.body;
  assertEntryDate(date);
  const measurement = await ProgressMeasurement.findOneAndUpdate(
    { user: req.user._id, date, metric },
    { $set: { value } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  sendSuccess(res, { measurement: present(measurement) }, 'Measurement saved');
});

export const listMeasurements = asyncHandler(async (req, res) => {
  const { metric, from, to } = req.query;
  const filter = { user: req.user._id };
  if (metric) filter.metric = metric;
  if (from || to) filter.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const items = await ProgressMeasurement.find(filter).sort({ date: 1 }).limit(1000).lean();
  sendSuccess(res, { measurements: items.map(present) });
});

// The most recent value of each metric the user has logged.
export const latestMeasurements = asyncHandler(async (req, res) => {
  const rows = await ProgressMeasurement.aggregate([
    { $match: { user: req.user._id } },
    { $sort: { date: -1 } },
    { $group: { _id: '$metric', id: { $first: '$_id' }, date: { $first: '$date' }, value: { $first: '$value' } } },
  ]);
  sendSuccess(res, { latest: rows.map((r) => ({ id: String(r.id), metric: r._id, date: r.date, value: r.value })) });
});

export const deleteMeasurement = asyncHandler(async (req, res) => {
  const removed = await ProgressMeasurement.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!removed) throw new AppError(404, 'Measurement not found.', 'NOT_FOUND');
  sendSuccess(res, {}, 'Measurement deleted');
});

// A week (Monday to Sunday) or calendar month overview built from saved records only.
export const getOverview = asyncHandler(async (req, res) => {
  const today = resolveToday(req.query.today);
  const date = req.query.date ?? today;
  const { period } = req.query;
  const { from, to } = period === 'month' ? monthRange(date) : weekRange(date);

  const [daily, nutritionTargets, measurements] = await Promise.all([
    loadDaily(req.user._id, from, to),
    loadNutritionTargets(req.user._id, to),
    ProgressMeasurement.find({ user: req.user._id, date: { $gte: from, $lte: to } }).lean(),
  ]);
  const overview = buildOverview({ from, to, todayKey: today, daily, nutritionTargets, waterTargetOn: hydrationTargetFor(req.user, await getSetting('defaultHydrationTargetMl')), measurements });
  sendSuccess(res, { period, ...overview });
});
