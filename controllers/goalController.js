import Goal from '../models/Goal.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import { hydrationTargetFor } from '../services/progressHelpers.js';
import { loadDaily } from '../services/progressService.js';
import { evaluateRateGoal, measurementProgress, recentWeekStarts, weekStart, weeklyMetrics } from '../services/progressRules.js';
import { getSetting } from '../services/settingsService.js';
import { resolveToday } from '../services/targetService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { sendSuccess } from '../utils/response.js';

const MAX_ACTIVE_GOALS = 20;
const WEEKS_SHOWN = 9; // the current week plus the 8 before it

async function latestValue(userId, metric) {
  return ProgressMeasurement.findOne({ user: userId, metric }).sort({ date: -1 }).lean();
}

// Progress is calculated now, from saved records. Nothing about progress is stored on the goal.
export async function withProgress(user, goals, today) {
  const needsWeeks = goals.some((g) => g.type !== 'measurement_target');
  let weeks = [];
  if (needsWeeks) {
    const starts = recentWeekStarts(today, WEEKS_SHOWN);
    const daily = await loadDaily(user._id, starts[0], addDaysKey(weekStart(today), 6));
    weeks = weeklyMetrics(starts, daily, hydrationTargetFor(user, await getSetting('defaultHydrationTargetMl')));
  }
  return Promise.all(goals.map(async (goal) => {
    const base = { id: String(goal._id), type: goal.type, metric: goal.metric, target: goal.target, startDate: goal.startDate, startValue: goal.startValue, status: goal.status };
    if (goal.type === 'measurement_target') {
      const latest = await latestValue(user._id, goal.metric);
      const current = latest && latest.date >= goal.startDate ? latest.value : goal.startValue; // nothing newer than the start: still the start value
      return { ...base, progress: { currentValue: current, latestDate: latest?.date, ...measurementProgress({ startValue: goal.startValue, targetValue: goal.target, currentValue: current }) } };
    }
    return { ...base, progress: evaluateRateGoal(goal, weeks, today) };
  }));
}

async function assertNoDuplicate(userId, { type, metric }, exceptId) {
  const clash = await Goal.exists({ user: userId, status: 'active', type, ...(metric && { metric }), ...(exceptId && { _id: { $ne: exceptId } }) });
  if (clash) throw new AppError(409, 'You already have an active goal like this. Edit it instead.', 'GOAL_EXISTS');
}

async function loadOwn(req) {
  const goal = await Goal.findOne({ _id: req.params.id, user: req.user._id });
  if (!goal) throw new AppError(404, 'Goal not found.', 'NOT_FOUND');
  return goal;
}

export const listGoals = asyncHandler(async (req, res) => {
  const today = resolveToday(req.query.today);
  const goals = await Goal.find({ user: req.user._id, status: req.query.status }).sort({ createdAt: 1 }).limit(50);
  sendSuccess(res, { today, goals: await withProgress(req.user, goals, today) });
});

export const createGoal = asyncHandler(async (req, res) => {
  const { type, metric, target, today: hint } = req.body;
  const today = resolveToday(hint);
  if ((await Goal.countDocuments({ user: req.user._id, status: 'active' })) >= MAX_ACTIVE_GOALS) {
    throw new AppError(422, `You can have up to ${MAX_ACTIVE_GOALS} active goals. Archive one first.`, 'GOAL_LIMIT');
  }
  await assertNoDuplicate(req.user._id, { type, metric });

  const data = { user: req.user._id, type, target, startDate: today };
  if (type === 'measurement_target') {
    const latest = await latestValue(req.user._id, metric);
    if (!latest) throw new AppError(422, 'Log a measurement for this first, so we know where you are starting from.', 'NO_MEASUREMENT');
    data.metric = metric;
    data.startValue = latest.value;
  }
  const goal = await Goal.create(data);
  const [result] = await withProgress(req.user, [goal], today);
  sendSuccess(res, { goal: result }, 'Goal created', 201);
});

export const updateGoal = asyncHandler(async (req, res) => {
  const goal = await loadOwn(req);
  const { target, status } = req.body;
  if (status === 'active' && goal.status !== 'active') {
    if ((await Goal.countDocuments({ user: req.user._id, status: 'active' })) >= MAX_ACTIVE_GOALS) throw new AppError(422, `You can have up to ${MAX_ACTIVE_GOALS} active goals.`, 'GOAL_LIMIT');
    await assertNoDuplicate(req.user._id, goal, goal._id);
  }
  if (target !== undefined) goal.target = target; // model validation checks the allowed range for this kind of goal
  if (status) goal.status = status;
  await goal.save();
  const [result] = await withProgress(req.user, [goal], resolveToday());
  sendSuccess(res, { goal: result }, 'Goal updated');
});

export const deleteGoal = asyncHandler(async (req, res) => {
  await (await loadOwn(req)).deleteOne();
  sendSuccess(res, {}, 'Goal deleted');
});
