import AuditLog from '../models/AuditLog.js';
import Exercise from '../models/Exercise.js';
import Food from '../models/Food.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import Recipe from '../models/Recipe.js';
import User from '../models/User.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { ACTIVE_USER_DEFINITION, countDistinctUsers, fillDailyCounts } from '../services/adminStats.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { sendSuccess } from '../utils/response.js';

const TREND_DAYS = 30;

async function activeUsers(since) {
  const filter = { date: { $gte: since } };
  const lists = await Promise.all([MealLog, HydrationLog, WorkoutSession, ProgressMeasurement].map((Model) => Model.distinct('user', filter)));
  return countDistinctUsers(...lists);
}

const publishCounts = async (Model) => ({ published: await Model.countDocuments({ status: 'published' }), draft: await Model.countDocuments({ status: 'draft' }) });

// Every number comes from the database. A section is only included when the admin has the permission for it,
// so the dashboard never shows more than the person is allowed to see. Nothing here is about an individual user.
export const getDashboard = asyncHandler(async (req, res) => {
  const can = (permission) => req.permissions.includes(permission);
  const today = new Date().toISOString().slice(0, 10);
  const sections = {};

  if (can('users.view')) {
    const from = addDaysKey(today, -(TREND_DAYS - 1));
    const [total, byStatus, newPerDay] = await Promise.all([
      User.countDocuments(),
      User.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      User.aggregate([
        { $match: { createdAt: { $gte: new Date(`${from}T00:00:00.000Z`) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      ]),
    ]);
    const registrationsPerDay = fillDailyCounts(newPerDay, from, today);
    sections.users = {
      total,
      byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
      newLast7Days: registrationsPerDay.slice(-7).reduce((n, d) => n + d.count, 0),
      newLast30Days: registrationsPerDay.reduce((n, d) => n + d.count, 0),
      registrationsPerDay,
    };
  }

  if (can('analytics.view')) {
    const [last7, last30] = await Promise.all([activeUsers(addDaysKey(today, -6)), activeUsers(addDaysKey(today, -29))]);
    sections.engagement = { activeLast7Days: last7, activeLast30Days: last30, definition: ACTIVE_USER_DEFINITION };
  }

  const content = {};
  if (can('nutrition.view')) {
    content.foods = await publishCounts(Food);
    content.recipes = await publishCounts(Recipe);
  }
  if (can('workouts.view')) {
    content.exercises = await publishCounts(Exercise);
    content.workoutPlans = await publishCounts(WorkoutPlan);
  }
  if (Object.keys(content).length > 0) sections.content = content;

  if (can('audit_logs.view')) {
    const recent = await AuditLog.find().sort({ createdAt: -1 }).limit(10).lean();
    sections.recentActivity = recent.map((l) => ({ id: String(l._id), action: l.action, adminEmail: l.adminEmail, resourceType: l.resourceType, createdAt: l.createdAt }));
  }

  sendSuccess(res, { generatedAt: new Date().toISOString(), sections });
});
