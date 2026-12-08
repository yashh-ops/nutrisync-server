import Goal from '../models/Goal.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import User from '../models/User.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { deleteAccountAndData } from '../services/accountService.js';
import { recordAudit } from '../services/auditService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysKey } from '../utils/dateKeys.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex } from '../utils/slugify.js';
import { withProgress } from './goalController.js';

// What an admin may see about an account: who it is and whether it is active. Health information (weight, height,
// body measurements, what someone ate) is deliberately NOT part of this, for any admin.
const toAccount = (user) => ({
  id: String(user._id), name: user.name, email: user.email, status: user.status,
  onboardingCompleted: user.onboardingCompleted, createdAt: user.createdAt,
});

async function loadUser(id) {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, 'User not found.', 'NOT_FOUND');
  return user;
}

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  sendPaginated(res, users.map(toAccount), { page, limit, total });
});

// Activity and consistency in aggregate (counts and dates only), and only for admins with analytics.view.
async function activitySummary(user) {
  const today = new Date().toISOString().slice(0, 10);
  const since = addDaysKey(today, -29);
  const mine = { user: user._id };
  const recent = { ...mine, date: { $gte: since } };
  const lastDate = async (Model) => (await Model.findOne(mine).sort({ date: -1 }).select('date').lean())?.date;

  const [foodDays, waterDays, workouts, measurements, dates, goals] = await Promise.all([
    MealLog.distinct('date', recent),
    HydrationLog.distinct('date', recent),
    WorkoutSession.countDocuments({ ...recent, status: 'completed' }),
    ProgressMeasurement.countDocuments(recent),
    Promise.all([MealLog, HydrationLog, WorkoutSession, ProgressMeasurement].map(lastDate)),
    Goal.find({ ...mine, status: 'active' }).limit(20),
  ]);
  const lastActivityDate = dates.filter(Boolean).sort().at(-1) ?? null;

  // Weekly goals: this week's count only. Measurement goals are listed without any values.
  const rateGoals = goals.filter((g) => g.type !== 'measurement_target');
  const evaluated = await withProgress(user, rateGoals, today);
  return {
    last30Days: { daysWithFoodLogged: foodDays.length, daysWithWaterLogged: waterDays.length, workoutsCompleted: workouts, measurementsLogged: measurements },
    lastActivityDate,
    // Tells "has not used the app" apart from "uses it but has not met a goal".
    hasLoggedData: lastActivityDate !== null,
    goals: [
      ...evaluated.map((g) => ({ type: g.type, target: g.target, thisWeek: { count: g.progress.current.count, met: g.progress.current.met } })),
      ...goals.filter((g) => g.type === 'measurement_target').map((g) => ({ type: g.type, metric: g.metric })),
    ],
  };
}

export const getUser = asyncHandler(async (req, res) => {
  const user = await loadUser(req.params.id);
  const result = { user: toAccount(user) };
  if (req.permissions.includes('analytics.view')) result.activity = await activitySummary(user);
  sendSuccess(res, result);
});

// Suspending signs the person out everywhere straight away and blocks sign-in until reactivated.
export const setUserStatus = asyncHandler(async (req, res) => {
  const user = await loadUser(req.params.id);
  const { status, reason } = req.body;
  if (user.status === 'deactivated') throw new AppError(409, 'This account was closed by the user and cannot be changed.', 'USER_DEACTIVATED');
  if (user.status === status) return sendSuccess(res, { user: toAccount(user) }, 'No change');

  user.status = status;
  if (status === 'suspended') user.tokenVersion += 1;
  await user.save();
  await recordAudit({
    actor: req.admin, req, action: status === 'suspended' ? 'user.suspend' : 'user.reactivate', resourceType: 'User', resourceId: user._id,
    metadata: reason ? { reason } : {},
  });
  sendSuccess(res, { user: toAccount(user) }, status === 'suspended' ? 'Account suspended' : 'Account reactivated');
});

// Permanent. The audit entry keeps the account id and the reason, not the person's email or any of their data.
export const deleteUser = asyncHandler(async (req, res) => {
  const user = await loadUser(req.params.id);
  if (req.body.confirmEmail !== user.email) throw new AppError(422, 'The email does not match this account.', 'CONFIRMATION_MISMATCH');
  await deleteAccountAndData(user._id);
  await recordAudit({ actor: req.admin, req, action: 'user.delete', resourceType: 'User', resourceId: user._id, metadata: req.body.reason ? { reason: req.body.reason } : {} });
  sendSuccess(res, {}, 'Account and data deleted');
});
