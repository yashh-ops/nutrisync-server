import Exercise from '../models/Exercise.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import { deleteImage } from '../services/imageService.js';
import { recordAudit } from '../services/auditService.js';
import { prescriptionProblems } from '../services/exerciseService.js';
import { toPlanDetail, toPlanSummary } from '../services/workoutPlanService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex, slugify } from '../utils/slugify.js';

const EXERCISE_FIELDS = 'name slug category muscleGroups equipment difficulty measurementType status';

async function loadPlan(id) {
  const plan = await WorkoutPlan.findById(id).populate('days.exercises.exercise', EXERCISE_FIELDS);
  if (!plan) throw new AppError(404, 'Workout plan not found.', 'NOT_FOUND');
  return plan;
}

// Every exercise must exist, and each entry must use the fields that match how the exercise is measured
// (reps for rep exercises, a duration for timed ones, a distance for distance ones).
async function assertDaysValid(days) {
  const ids = [...new Set(days.flatMap((d) => d.exercises.map((e) => e.exercise)))];
  const found = await Exercise.find({ _id: { $in: ids } }).select('name measurementType');
  if (found.length !== ids.length) throw new AppError(422, 'One of the exercises is not in the exercise library.', 'EXERCISE_NOT_FOUND');

  const byId = new Map(found.map((e) => [String(e._id), e]));
  const messages = [];
  days.forEach((day, dayIndex) => {
    for (const entry of day.exercises) {
      const exercise = byId.get(String(entry.exercise));
      for (const problem of prescriptionProblems(exercise.measurementType, entry)) {
        messages.push(`Day ${dayIndex + 1}, ${exercise.name}: ${problem}`);
      }
    }
  });
  if (messages.length > 0) throw new AppError(422, messages.join('. '), 'PLAN_EXERCISE_MISMATCH');
}

const audit = (req, action, plan, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'WorkoutPlan', resourceId: plan._id, metadata: { name: plan.name, ...metadata } });

export const listPlans = asyncHandler(async (req, res) => {
  const { page, limit, q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (q) filter.name = new RegExp(escapeRegex(q), 'i');
  const [plans, total] = await Promise.all([
    WorkoutPlan.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    WorkoutPlan.countDocuments(filter),
  ]);
  sendPaginated(res, plans.map((p) => ({ ...toPlanSummary(p), status: p.status, updatedAt: p.updatedAt })), { page, limit, total });
});

export const getPlan = asyncHandler(async (req, res) => {
  const plan = await loadPlan(req.params.id);
  // The form needs ids and raw numbers, so send the stored plan plus the friendly detail.
  sendSuccess(res, { plan: { ...toPlanDetail(plan), status: plan.status, updatedAt: plan.updatedAt } });
});

export const createPlan = asyncHandler(async (req, res) => {
  await assertDaysValid(req.body.days);
  const slug = slugify(req.body.name);
  if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
  if (await WorkoutPlan.exists({ slug })) throw new AppError(409, 'A workout plan with this name already exists.', 'PLAN_EXISTS');
  const created = await WorkoutPlan.create({ ...req.body, videoId: req.body.videoId || undefined, slug, status: 'draft', createdBy: req.admin._id, updatedBy: req.admin._id });
  const plan = await loadPlan(created._id);
  await audit(req, 'workout_plan.create', plan);
  sendSuccess(res, { plan: { ...toPlanDetail(plan), status: plan.status, updatedAt: plan.updatedAt } }, 'Workout plan created', 201);
});

export const updatePlan = asyncHandler(async (req, res) => {
  const plan = await loadPlan(req.params.id);
  if (req.body.days) await assertDaysValid(req.body.days);
  for (const [key, value] of Object.entries(req.body)) plan[key] = key === 'videoId' && value === '' ? undefined : value; // keys limited by the strict schema
  plan.updatedBy = req.admin._id;
  await plan.save();
  const fresh = await loadPlan(plan._id);
  await audit(req, 'workout_plan.update', fresh, { fields: Object.keys(req.body) });
  sendSuccess(res, { plan: { ...toPlanDetail(fresh), status: fresh.status, updatedAt: fresh.updatedAt } }, 'Workout plan updated');
});

// A plan can only go public when every exercise in it is published.
export const publishPlan = asyncHandler(async (req, res) => {
  const plan = await loadPlan(req.params.id);
  const unpublished = plan.days.flatMap((d) => d.exercises).filter((e) => e.exercise.status !== 'published').map((e) => e.exercise.name);
  if (unpublished.length > 0) {
    throw new AppError(422, `Publish these exercises first: ${[...new Set(unpublished)].join(', ')}`, 'PLAN_EXERCISE_UNPUBLISHED');
  }
  plan.status = 'published';
  plan.publishedAt = new Date();
  plan.updatedBy = req.admin._id;
  await plan.save();
  await audit(req, 'workout_plan.publish', plan);
  sendSuccess(res, { plan: { ...toPlanDetail(plan), status: plan.status } }, 'Workout plan published');
});

export const unpublishPlan = asyncHandler(async (req, res) => {
  const plan = await loadPlan(req.params.id);
  plan.status = 'draft';
  plan.updatedBy = req.admin._id;
  await plan.save();
  await audit(req, 'workout_plan.unpublish', plan);
  sendSuccess(res, { plan: { ...toPlanDetail(plan), status: plan.status } }, 'Workout plan unpublished');
});

export const deletePlan = asyncHandler(async (req, res) => {
  const plan = await loadPlan(req.params.id);
  const imageId = plan.image?.publicId;
  await plan.deleteOne();
  await deleteImage(imageId); // best effort: removes the picture from Cloudinary too
  await audit(req, 'workout_plan.delete', plan);
  sendSuccess(res, {}, 'Workout plan deleted');
});
