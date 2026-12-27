import Exercise from '../models/Exercise.js';
import UserWorkout from '../models/UserWorkout.js';
import { deleteImage } from '../services/imageService.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { recordAudit } from '../services/auditService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex, slugify } from '../utils/slugify.js';

async function loadExercise(id) {
  const exercise = await Exercise.findById(id);
  if (!exercise) throw new AppError(404, 'Exercise not found.', 'NOT_FOUND');
  return exercise;
}

const usedInPlan = (id) => WorkoutPlan.exists({ 'days.exercises.exercise': id });
// Used by a user's saved workout or logged in a session: their history points at it.
const usedByUsers = async (id) => Boolean((await UserWorkout.exists({ 'exercises.exercise': id })) || (await WorkoutSession.exists({ 'exercises.exercise': id })));
const audit = (req, action, exercise, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'Exercise', resourceId: exercise._id, metadata: { name: exercise.name, ...metadata } });

export const listExercises = asyncHandler(async (req, res) => {
  const { page, limit, q, status, muscle } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (muscle) filter.muscleGroups = muscle;
  if (q) filter.searchText = new RegExp(escapeRegex(q.toLowerCase()));
  const [items, total] = await Promise.all([
    Exercise.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
    Exercise.countDocuments(filter),
  ]);
  sendPaginated(res, items.map((e) => e.toJSON()), { page, limit, total });
});

export const getExercise = asyncHandler(async (req, res) => {
  sendSuccess(res, { exercise: (await loadExercise(req.params.id)).toJSON() });
});

export const createExercise = asyncHandler(async (req, res) => {
  const slug = slugify(req.body.name);
  if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
  if (await Exercise.exists({ slug })) throw new AppError(409, 'An exercise with this name already exists.', 'EXERCISE_EXISTS');
  const exercise = await Exercise.create({ ...req.body, videoId: req.body.videoId || undefined, slug, status: 'draft', createdBy: req.admin._id, updatedBy: req.admin._id });
  await audit(req, 'exercise.create', exercise);
  sendSuccess(res, { exercise: exercise.toJSON() }, 'Exercise created', 201);
});

export const updateExercise = asyncHandler(async (req, res) => {
  const exercise = await loadExercise(req.params.id);
  // Changing how an exercise is measured could invalidate plans that already use it.
  if (req.body.measurementType && req.body.measurementType !== exercise.measurementType) {
    if (await usedInPlan(exercise._id)) throw new AppError(409, 'This exercise is used in a workout plan, so how it is measured cannot change.', 'EXERCISE_IN_PLAN');
    if (await usedByUsers(exercise._id)) throw new AppError(409, 'Users have logged or saved this exercise, so how it is measured cannot change.', 'EXERCISE_IN_USE');
  }
  for (const [key, value] of Object.entries(req.body)) exercise[key] = (key === 'mediaUrl' || key === 'videoId') && value === '' ? undefined : value;
  exercise.updatedBy = req.admin._id;
  await exercise.save();
  await audit(req, 'exercise.update', exercise, { fields: Object.keys(req.body) });
  sendSuccess(res, { exercise: exercise.toJSON() }, 'Exercise updated');
});

export const publishExercise = asyncHandler(async (req, res) => {
  const exercise = await loadExercise(req.params.id);
  exercise.status = 'published';
  exercise.publishedAt = new Date();
  exercise.updatedBy = req.admin._id;
  await exercise.save();
  await audit(req, 'exercise.publish', exercise);
  sendSuccess(res, { exercise: exercise.toJSON() }, 'Exercise published');
});

export const unpublishExercise = asyncHandler(async (req, res) => {
  const exercise = await loadExercise(req.params.id);
  exercise.status = 'draft';
  exercise.updatedBy = req.admin._id;
  await exercise.save();
  await audit(req, 'exercise.unpublish', exercise);
  sendSuccess(res, { exercise: exercise.toJSON() }, 'Exercise unpublished');
});

// An exercise that a workout plan uses cannot be deleted. Remove it from the plan, or unpublish it.
export const deleteExercise = asyncHandler(async (req, res) => {
  const exercise = await loadExercise(req.params.id);
  if (await usedInPlan(exercise._id)) {
    throw new AppError(409, 'A workout plan uses this exercise. Remove it from the plan first, or unpublish it.', 'EXERCISE_IN_PLAN');
  }
  if (await usedByUsers(exercise._id)) {
    throw new AppError(409, 'Users have logged or saved this exercise. Unpublish it instead of deleting it.', 'EXERCISE_IN_USE');
  }
  const imageId = exercise.image?.publicId;
  await exercise.deleteOne();
  await deleteImage(imageId); // best effort: removes the picture from Cloudinary too
  await audit(req, 'exercise.delete', exercise);
  sendSuccess(res, {}, 'Exercise deleted');
});
