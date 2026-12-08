import WorkoutPlan from '../models/WorkoutPlan.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex } from '../utils/slugify.js';
import { toPlanDetail, toPlanSummary } from '../services/workoutPlanService.js';

const EXERCISE_FIELDS = 'name slug category muscleGroups equipment difficulty measurementType status';

// Public: published plans only.
export const listPlans = asyncHandler(async (req, res) => {
  const { page, limit, q, difficulty, goal } = req.query;
  const filter = { status: 'published' };
  if (difficulty) filter.difficulty = difficulty;
  if (goal) filter.goal = goal;
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  const [plans, total] = await Promise.all([
    WorkoutPlan.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    WorkoutPlan.countDocuments(filter),
  ]);
  sendPaginated(res, plans.map(toPlanSummary), { page, limit, total });
});

export const getPlan = asyncHandler(async (req, res) => {
  const plan = await WorkoutPlan.findOne({ _id: req.params.id, status: 'published' }).populate('days.exercises.exercise', EXERCISE_FIELDS).lean();
  if (!plan) throw new AppError(404, 'Workout plan not found.', 'NOT_FOUND');
  sendSuccess(res, { plan: toPlanDetail(plan) });
});
