import Exercise from '../models/Exercise.js';
import { rankAlternatives, toExerciseCard, toPublicExercise } from '../services/exerciseService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex } from '../utils/slugify.js';

// Public: published exercises only.
export const listExercises = asyncHandler(async (req, res) => {
  const { page, limit, q, muscle, equipment, difficulty, category } = req.query;
  const filter = { status: 'published' };
  if (muscle) filter.muscleGroups = muscle;
  if (equipment) filter.equipment = equipment;
  if (difficulty) filter.difficulty = difficulty;
  if (category) filter.category = category;
  if (q) filter.searchText = new RegExp(escapeRegex(q.toLowerCase()));

  const [items, total] = await Promise.all([
    Exercise.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Exercise.countDocuments(filter),
  ]);
  sendPaginated(res, items.map(toExerciseCard), { page, limit, total });
});

export const getExercise = asyncHandler(async (req, res) => {
  const exercise = await Exercise.findOne({ _id: req.params.id, status: 'published' }).lean();
  if (!exercise) throw new AppError(404, 'Exercise not found.', 'NOT_FOUND');

  // Alternatives are found by rule (see rankAlternatives), among published exercises that share a muscle group.
  const candidates = await Exercise.find({ status: 'published', _id: { $ne: exercise._id }, category: exercise.category, muscleGroups: { $in: exercise.muscleGroups } }).limit(60).lean();
  sendSuccess(res, { exercise: toPublicExercise(exercise), alternatives: rankAlternatives(exercise, candidates).map(toExerciseCard) });
});
