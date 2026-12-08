import AuditLog from '../models/AuditLog.js';
import Exercise from '../models/Exercise.js';
import Food from '../models/Food.js';
import Goal from '../models/Goal.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import MealPlan from '../models/MealPlan.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import Recipe from '../models/Recipe.js';
import User from '../models/User.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { recordAudit } from '../services/auditService.js';
import { MIN_GROUP_SIZE, fillSeries, hideSmallGroups, resolveRange, toCsv } from '../services/reportService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { sendSuccess } from '../utils/response.js';

// Every report is AGGREGATED: counts and totals across users, never one person's records. Lists of "top" items
// leave out anything used by fewer than MIN_GROUP_SIZE people. Each report states its own definition.

const utcStart = (key) => new Date(`${key}T00:00:00.000Z`);
const utcEndExclusive = (key) => new Date(`${addDaysKey(key, 1)}T00:00:00.000Z`);
const dateMatch = ({ from, to }) => ({ date: { $gte: from, $lte: to } });
const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
const COL = (key, label) => ({ key, label });

// Per day: how many different users logged something, and how many records, in one collection.
async function dailyUsage(Model, match, extra = {}) {
  const rows = await Model.aggregate([
    { $match: { ...match, ...extra } },
    { $group: { _id: { date: '$date', user: '$user' }, records: { $sum: 1 } } },
    { $group: { _id: '$_id.date', users: { $sum: 1 }, records: { $sum: '$records' } } },
  ]);
  return rows;
}

async function userActivity(range) {
  const match = dateMatch(range);
  const registrations = await User.aggregate([
    { $match: { createdAt: { $gte: utcStart(range.from), $lt: utcEndExclusive(range.to) } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, registrations: { $sum: 1 } } },
  ]);
  const union = (Model) => ({ $unionWith: { coll: Model.collection.name, pipeline: [{ $match: match }, { $project: { _id: 0, date: 1, user: 1 } }] } });
  const base = [{ $match: match }, { $project: { _id: 0, date: 1, user: 1 } }, union(HydrationLog), union(WorkoutSession), union(ProgressMeasurement)];
  const [activeDaily, distinct] = await Promise.all([
    MealLog.aggregate([...base, { $group: { _id: { date: '$date', user: '$user' } } }, { $group: { _id: '$_id.date', activeUsers: { $sum: 1 } } }]),
    MealLog.aggregate([...base, { $group: { _id: '$user' } }, { $count: 'n' }]),
  ]);

  const merged = new Map(registrations.map((r) => [r._id, { _id: r._id, registrations: r.registrations }]));
  for (const a of activeDaily) merged.set(a._id, { ...(merged.get(a._id) ?? { _id: a._id }), activeUsers: a.activeUsers });
  const rows = fillSeries([...merged.values()], range.from, range.to, ['registrations', 'activeUsers']);

  return {
    definition: 'Registrations: accounts created that day. Active users: different people with at least one saved food, water, workout or body-measurement record dated that day (signing in alone does not count; how much they logged does not matter).',
    summary: [{ label: 'Registrations', value: sum(rows, 'registrations') }, { label: 'Different active users in the period', value: distinct[0]?.n ?? 0 }],
    tables: [{ name: 'daily', title: 'Registrations and active users per day', chart: { key: 'activeUsers', label: 'Active users' }, columns: [COL('date', 'Date'), COL('registrations', 'Registrations'), COL('activeUsers', 'Active users')], rows }],
  };
}

async function nutritionReport(range) {
  const daily = await dailyUsage(MealLog, dateMatch(range));
  const rows = fillSeries(daily.map((d) => ({ _id: d._id, usersLogging: d.users, entries: d.records })), range.from, range.to, ['usersLogging', 'entries']);
  const distinct = (await MealLog.distinct('user', dateMatch(range))).length;
  const userDays = sum(rows, 'usersLogging');
  return {
    definition: 'Users logging: different people with at least one food entry that day. Entries: food entries saved that day. Average days per user = user-days of logging divided by the different people who logged at all in the period.',
    summary: [{ label: 'Food entries', value: sum(rows, 'entries') }, { label: 'Different people logging food', value: distinct }, { label: 'Average days logged per person', value: distinct ? Math.round((userDays / distinct) * 10) / 10 : 0 }],
    tables: [{ name: 'daily', title: 'Food logging per day', chart: { key: 'usersLogging', label: 'People logging food' }, columns: [COL('date', 'Date'), COL('usersLogging', 'People logging'), COL('entries', 'Entries')], rows }],
  };
}

async function workoutReport(range) {
  const match = { ...dateMatch(range), status: 'completed' };
  const daily = await WorkoutSession.aggregate([
    { $match: match },
    { $group: { _id: { date: '$date', user: '$user' }, sessions: { $sum: 1 } } },
    { $group: { _id: '$_id.date', usersTraining: { $sum: 1 }, completedSessions: { $sum: '$sessions' } } },
  ]);
  const rows = fillSeries(daily, range.from, range.to, ['usersTraining', 'completedSessions']);
  const distinct = (await WorkoutSession.distinct('user', match)).length;
  const sessions = sum(rows, 'completedSessions');
  return {
    definition: 'Completed sessions: workouts that were finished (not discarded or still in progress), by the day they were done. People training: different people with at least one completed session that day.',
    summary: [{ label: 'Completed workouts', value: sessions }, { label: 'Different people training', value: distinct }, { label: 'Average workouts per person', value: distinct ? Math.round((sessions / distinct) * 10) / 10 : 0 }],
    tables: [{ name: 'daily', title: 'Completed workouts per day', chart: { key: 'completedSessions', label: 'Completed workouts' }, columns: [COL('date', 'Date'), COL('usersTraining', 'People training'), COL('completedSessions', 'Completed workouts')], rows }],
  };
}

// A snapshot of goals as they are now (the date range does not apply). No individual's progress is included.
async function goalsReport() {
  const rows = await Goal.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$type', activeGoals: { $sum: 1 }, users: { $addToSet: '$user' } } }, { $project: { activeGoals: 1, users: { $size: '$users' } } }, { $sort: { _id: 1 } }]);
  const withGoals = (await Goal.distinct('user', { status: 'active' })).length;
  return {
    definition: 'A snapshot of ACTIVE goals right now, so the date range does not apply. It counts goals and people, and says nothing about how anyone is doing against their goals.',
    summary: [{ label: 'Active goals', value: sum(rows, 'activeGoals') }, { label: 'People with at least one active goal', value: withGoals }],
    tables: [{ name: 'by-type', title: 'Active goals by type', columns: [COL('type', 'Goal type'), COL('activeGoals', 'Active goals'), COL('users', 'People')], rows: rows.map((r) => ({ type: r._id, activeGoals: r.activeGoals, users: r.users })) }],
  };
}

async function namedTop(rows, Model, valueKey) {
  const found = await Model.find({ _id: { $in: rows.map((r) => r._id) } }).select('name').lean();
  const names = new Map(found.map((f) => [String(f._id), f.name]));
  return rows.map((r) => ({ name: names.get(String(r._id)) ?? '(removed item)', [valueKey]: r.count, users: r.users }));
}
const top = (count) => [{ $project: { count: 1, users: { $size: '$users' } } }, { $match: { users: { $gte: MIN_GROUP_SIZE } } }, { $sort: { count: -1, _id: 1 } }, { $limit: count }];

async function contentReport(range) {
  const match = dateMatch(range);
  const [foods, recipes, plans, exercises] = await Promise.all([
    MealLog.aggregate([{ $match: match }, { $group: { _id: '$food', count: { $sum: 1 }, users: { $addToSet: '$user' } } }, ...top(10)]),
    MealPlan.aggregate([{ $match: { updatedAt: { $gte: utcStart(range.from), $lt: utcEndExclusive(range.to) } } }, { $unwind: '$items' }, { $group: { _id: '$items.recipe', count: { $sum: 1 }, users: { $addToSet: '$user' } } }, ...top(10)]),
    WorkoutSession.aggregate([{ $match: { ...match, sourceType: 'plan' } }, { $group: { _id: '$sourceId', count: { $sum: 1 }, users: { $addToSet: '$user' } } }, ...top(10)]),
    WorkoutSession.aggregate([{ $match: match }, { $unwind: '$exercises' }, { $group: { _id: '$exercises.exercise', count: { $sum: 1 }, users: { $addToSet: '$user' } } }, ...top(10)]),
  ]);
  const table = (name, title, label, rows) => ({ name, title, columns: [COL('name', 'Name'), COL('count', label), COL('users', 'People')], rows });
  return {
    definition: `The most used published content in the period. Each list shows up to 10 items and leaves out anything used by fewer than ${MIN_GROUP_SIZE} different people, so no list can point at an individual. Foods: times logged. Recipes: times planned (in plans saved in the period). Workout plans: sessions started from the plan. Exercises: times included in a workout session.`,
    summary: [],
    tables: [
      table('foods', 'Most logged foods', 'Times logged', (await namedTop(foods, Food, 'count')).map(({ name, count, users }) => ({ name, count, users }))),
      table('recipes', 'Most planned recipes', 'Times planned', await namedTop(recipes, Recipe, 'count')),
      table('workout-plans', 'Most used workout plans', 'Sessions', await namedTop(plans, WorkoutPlan, 'count')),
      table('exercises', 'Most used exercises', 'Times included', await namedTop(exercises, Exercise, 'count')),
    ].map((t) => ({ ...t, rows: hideSmallGroups(t.rows) })),
  };
}

async function operationsReport(range) {
  const rows = await AuditLog.aggregate([
    { $match: { createdAt: { $gte: utcStart(range.from), $lt: utcEndExclusive(range.to) } } },
    { $group: { _id: '$action', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ]);
  const admins = await AuditLog.distinct('admin', { createdAt: { $gte: utcStart(range.from), $lt: utcEndExclusive(range.to) } });
  return {
    definition: 'Administrator actions recorded in the audit log during the period, grouped by type. It counts actions only and contains no personal data.',
    summary: [{ label: 'Recorded actions', value: sum(rows, 'count') }, { label: 'Different administrators', value: admins.length }],
    tables: [{ name: 'actions', title: 'Administrator actions', columns: [COL('action', 'Action'), COL('count', 'Times')], rows: rows.map((r) => ({ action: r._id, count: r.count })) }],
  };
}

const REPORTS = {
  'user-activity': userActivity, nutrition: nutritionReport, workouts: workoutReport, goals: goalsReport, content: contentReport, operations: operationsReport,
};

async function build(req) {
  const range = resolveRange(req.query, new Date().toISOString().slice(0, 10));
  return { report: req.params.report, ...range, ...(await REPORTS[req.params.report](range)) };
}

export const getReport = asyncHandler(async (req, res) => sendSuccess(res, await build(req)));

// CSV of one table of a report. A separate permission (analytics.export), and every export is recorded in the audit log.
export const exportReport = asyncHandler(async (req, res) => {
  const result = await build(req);
  const table = req.query.table ? result.tables.find((t) => t.name === req.query.table) : result.tables[0];
  if (!table) throw new AppError(404, 'That table does not exist in this report.', 'NOT_FOUND');

  await recordAudit({ actor: req.admin, req, action: 'report.export', resourceType: 'Report', resourceId: result.report, metadata: { table: table.name, from: result.from, to: result.to } });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nutrisync-${result.report}-${table.name}-${result.from}-to-${result.to}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(toCsv(table.columns, table.rows));
});
