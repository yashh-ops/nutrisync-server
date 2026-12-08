import UserWorkout from '../models/UserWorkout.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import { describePrescription, toExerciseCard } from '../services/exerciseService.js';
import { validateWorkoutEntries } from '../services/workoutEntries.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

const MAX_WORKOUTS = 50;
const EXERCISE_FIELDS = 'name slug category muscleGroups equipment difficulty measurementType status';

// Every query includes the signed-in user's id, so nobody can see or change another user's workouts.
async function loadOwn(req) {
  const workout = await UserWorkout.findOne({ _id: req.params.id, user: req.user._id });
  if (!workout) throw new AppError(404, 'Workout not found.', 'NOT_FOUND');
  return workout;
}

const detail = async (workout) => {
  await workout.populate('exercises.exercise', EXERCISE_FIELDS);
  return {
    id: String(workout._id),
    name: workout.name,
    exercises: workout.exercises.filter((e) => e.exercise).map((e) => ({
      id: String(e._id), exercise: toExerciseCard(e.exercise), sets: e.sets, reps: e.reps, durationSeconds: e.durationSeconds,
      distanceMeters: e.distanceMeters, restSeconds: e.restSeconds, note: e.note, prescription: describePrescription(e.exercise.measurementType, e),
    })),
  };
};

export const listWorkouts = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const filter = { user: req.user._id };
  const [items, total] = await Promise.all([
    UserWorkout.find(filter).sort({ updatedAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    UserWorkout.countDocuments(filter),
  ]);
  sendPaginated(res, items.map((w) => ({ id: String(w._id), name: w.name, exerciseCount: w.exercises.length, updatedAt: w.updatedAt })), { page, limit, total });
});

export const getWorkout = asyncHandler(async (req, res) => sendSuccess(res, { workout: await detail(await loadOwn(req)) }));

async function assertRoom(userId) {
  if ((await UserWorkout.countDocuments({ user: userId })) >= MAX_WORKOUTS) {
    throw new AppError(422, `You can have up to ${MAX_WORKOUTS} saved workouts. Delete one first.`, 'WORKOUT_LIMIT');
  }
}

export const createWorkout = asyncHandler(async (req, res) => {
  await assertRoom(req.user._id);
  await validateWorkoutEntries(req.body.exercises);
  const workout = await UserWorkout.create({ user: req.user._id, name: req.body.name, exercises: req.body.exercises });
  sendSuccess(res, { workout: await detail(workout) }, 'Workout saved', 201);
});

export const updateWorkout = asyncHandler(async (req, res) => {
  const workout = await loadOwn(req);
  if (req.body.exercises) {
    await validateWorkoutEntries(req.body.exercises);
    workout.exercises = req.body.exercises;
  }
  if (req.body.name) workout.name = req.body.name;
  await workout.save();
  sendSuccess(res, { workout: await detail(workout) }, 'Workout updated');
});

export const deleteWorkout = asyncHandler(async (req, res) => {
  await (await loadOwn(req)).deleteOne();
  sendSuccess(res, {}, 'Workout deleted');
});

// Copies one day of an official plan into the user's own workouts (their copy, not a link).
export const createFromPlan = asyncHandler(async (req, res) => {
  await assertRoom(req.user._id);
  const plan = await WorkoutPlan.findOne({ _id: req.body.planId, status: 'published' });
  const day = plan?.days.id(req.body.dayId);
  if (!day) throw new AppError(404, 'Workout plan day not found.', 'NOT_FOUND');
  const exercises = day.exercises.map((e) => ({ exercise: e.exercise, sets: e.sets, reps: e.reps, durationSeconds: e.durationSeconds, distanceMeters: e.distanceMeters, restSeconds: e.restSeconds, note: e.note }));
  const workout = await UserWorkout.create({ user: req.user._id, name: `${plan.name}: ${day.name}`.slice(0, 80), exercises });
  sendSuccess(res, { workout: await detail(workout) }, 'Saved to your workouts', 201);
});
