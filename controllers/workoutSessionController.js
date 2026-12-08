import Exercise from '../models/Exercise.js';
import UserWorkout from '../models/UserWorkout.js';
import WorkoutPlan from '../models/WorkoutPlan.js';
import WorkoutSession from '../models/WorkoutSession.js';
import { assertEntryDate } from '../services/mealService.js';
import { dayTotals, exerciseHistory, previousPerformance, setProblems, summariseSession } from '../services/workoutMetrics.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

const MAX_EXERCISES = 30;
const MAX_SESSION_SECONDS = 12 * 3600; // a forgotten session cannot claim days of training

// Every query includes the signed-in user's id, so nobody can see or change another user's sessions.
async function loadOwn(req) {
  const session = await WorkoutSession.findOne({ _id: req.params.id, user: req.user._id });
  if (!session) throw new AppError(404, 'Workout session not found.', 'NOT_FOUND');
  return session;
}
const requireInProgress = (session) => {
  if (session.status !== 'in_progress') throw new AppError(409, 'This workout is already finished.', 'SESSION_COMPLETED');
};

const entryFrom = (exercise, planned = {}) => {
  const count = planned.sets ?? (exercise.measurementType === 'reps' || exercise.measurementType === 'weight_reps' ? 3 : 1);
  return {
    exercise: exercise._id,
    exerciseName: exercise.name,
    measurementType: exercise.measurementType,
    restSeconds: planned.restSeconds ?? 60,
    target: planned.sets ? { sets: planned.sets, reps: planned.reps, durationSeconds: planned.durationSeconds, distanceMeters: planned.distanceMeters } : undefined,
    sets: Array.from({ length: count }, () => ({ completed: false })),
  };
};

// What the response shows: the session, its totals from completed sets, and (for sessions in progress) how each
// exercise went last time, so people can compare.
async function present(session) {
  const json = session.toJSON();
  const summary = summariseSession(session);
  const summaryById = new Map(summary.exercises.map((e) => [e.entryId, e]));
  const result = { ...json, totals: { setsCompleted: summary.setsCompleted, volumeKg: summary.volumeKg }, exercises: json.exercises.map((e) => ({ ...e, summary: summaryById.get(String(e.id)) })) };

  if (session.status === 'in_progress') {
    const ids = session.exercises.map((e) => e.exercise);
    const recent = await WorkoutSession.find({ user: session.user, status: 'completed', 'exercises.exercise': { $in: ids } }).sort({ completedAt: -1 }).limit(50).lean();
    const previous = previousPerformance(ids, recent, session._id);
    result.exercises = result.exercises.map((e) => {
      const p = previous.get(String(e.exercise));
      return { ...e, previous: p ? { date: p.date, sets: p.sets.map(({ _id, completed, ...rest }) => rest), topWeightKg: p.topWeightKg, volumeKg: p.volumeKg } : undefined };
    });
  }
  return result;
}

export const startSession = asyncHandler(async (req, res) => {
  const { date, from } = req.body;
  assertEntryDate(date);

  const open = await WorkoutSession.findOne({ user: req.user._id, status: 'in_progress' }).select('_id');
  if (open) throw new AppError(409, 'You already have a workout in progress.', 'SESSION_IN_PROGRESS', { sessionId: String(open._id) });

  let name = 'Workout';
  let sourceId;
  let exercises = [];
  if (from.type === 'plan') {
    const plan = await WorkoutPlan.findOne({ _id: from.planId, status: 'published' }).populate('days.exercises.exercise', 'name measurementType');
    const day = plan?.days.id(from.dayId);
    if (!day) throw new AppError(404, 'Workout plan day not found.', 'NOT_FOUND');
    name = `${plan.name}: ${day.name}`.slice(0, 120);
    sourceId = plan._id;
    exercises = day.exercises.filter((e) => e.exercise).map((e) => entryFrom(e.exercise, e));
  } else if (from.type === 'custom') {
    const workout = await UserWorkout.findOne({ _id: from.workoutId, user: req.user._id }).populate('exercises.exercise', 'name measurementType');
    if (!workout) throw new AppError(404, 'Workout not found.', 'NOT_FOUND');
    name = workout.name;
    sourceId = workout._id;
    exercises = workout.exercises.filter((e) => e.exercise).map((e) => entryFrom(e.exercise, e));
  } else if (from.name) {
    name = from.name;
  }

  const session = await WorkoutSession.create({ user: req.user._id, date, name, sourceType: from.type, sourceId, exercises });
  sendSuccess(res, { session: await present(session) }, 'Workout started', 201);
});

export const getSession = asyncHandler(async (req, res) => sendSuccess(res, { session: await present(await loadOwn(req)) }));

export const listSessions = asyncHandler(async (req, res) => {
  const { page, limit, status, from, to } = req.query;
  const filter = { user: req.user._id };
  if (status) filter.status = status;
  if (from || to) filter.date = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const [sessions, total] = await Promise.all([
    WorkoutSession.find(filter).sort({ date: -1, startedAt: -1 }).skip((page - 1) * limit).limit(limit),
    WorkoutSession.countDocuments(filter),
  ]);
  sendPaginated(res, sessions.map((s) => {
    const summary = summariseSession(s);
    return { id: String(s._id), date: s.date, name: s.name, status: s.status, exerciseCount: s.exercises.length, setsCompleted: summary.setsCompleted, volumeKg: summary.volumeKg, durationSeconds: s.durationSeconds };
  }), { page, limit, total });
});

// Replaces the sets of one exercise. Fields must fit the exercise's measurement type, and a set can only be
// marked completed once it has the values that type needs.
export const saveSets = asyncHandler(async (req, res) => {
  const session = await loadOwn(req);
  requireInProgress(session);
  const entry = session.exercises.id(req.params.entryId);
  if (!entry) throw new AppError(404, 'Exercise not found in this workout.', 'NOT_FOUND');

  const messages = [];
  req.body.sets.forEach((set, index) => setProblems(entry.measurementType, set).forEach((p) => messages.push(`Set ${index + 1}: ${p}`)));
  if (messages.length > 0) throw new AppError(422, messages.join('. '), 'INVALID_SET');

  entry.sets = req.body.sets;
  await session.save();
  sendSuccess(res, { session: await present(session) }, 'Saved');
});

export const addExercise = asyncHandler(async (req, res) => {
  const session = await loadOwn(req);
  requireInProgress(session);
  if (session.exercises.length >= MAX_EXERCISES) throw new AppError(422, 'This workout has too many exercises.', 'WORKOUT_FULL');
  const exercise = await Exercise.findOne({ _id: req.body.exerciseId, status: 'published' }).select('name measurementType');
  if (!exercise) throw new AppError(404, 'Exercise not found.', 'NOT_FOUND');
  session.exercises.push(entryFrom(exercise));
  await session.save();
  sendSuccess(res, { session: await present(session) }, 'Exercise added', 201);
});

export const removeExercise = asyncHandler(async (req, res) => {
  const session = await loadOwn(req);
  requireInProgress(session);
  if (!session.exercises.id(req.params.entryId)) throw new AppError(404, 'Exercise not found in this workout.', 'NOT_FOUND');
  session.exercises.pull(req.params.entryId);
  await session.save();
  sendSuccess(res, { session: await present(session) }, 'Exercise removed');
});

export const finishSession = asyncHandler(async (req, res) => {
  const session = await loadOwn(req);
  requireInProgress(session);
  if (summariseSession(session).setsCompleted === 0) {
    throw new AppError(422, 'Complete at least one set before finishing. You can also discard the workout.', 'NO_COMPLETED_SETS');
  }
  const now = new Date();
  session.status = 'completed';
  session.completedAt = now;
  session.durationSeconds = Math.min(Math.round((now - session.startedAt) / 1000), MAX_SESSION_SECONDS);
  if (req.body.notes) session.notes = req.body.notes;
  await session.save();
  sendSuccess(res, { session: await present(session) }, 'Workout saved');
});

export const deleteSession = asyncHandler(async (req, res) => {
  await (await loadOwn(req)).deleteOne();
  sendSuccess(res, {}, 'Workout deleted');
});

// Per-day totals for completed sessions in a range (max 62 days). Days without a session are absent.
export const getSummary = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const sessions = await WorkoutSession.find({ user: req.user._id, status: 'completed', date: { $gte: from, $lte: to } }).limit(500);
  sendSuccess(res, { from, to, days: dayTotals(sessions) });
});

// One exercise over time (oldest first) with all-time bests, from the user's latest 200 sessions that include it.
export const getExerciseHistory = asyncHandler(async (req, res) => {
  const { exerciseId } = req.params;
  const sessions = await WorkoutSession.find({ user: req.user._id, status: 'completed', 'exercises.exercise': exerciseId }).sort({ date: -1 }).limit(200);
  sendSuccess(res, { exerciseId, ...exerciseHistory(exerciseId, sessions) });
});
