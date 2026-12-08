import Exercise from '../models/Exercise.js';
import AppError from '../utils/AppError.js';
import { prescriptionProblems } from './exerciseService.js';

// Checks the exercises in a user's own workout: they must exist and be published, and each entry must use the
// fields that match how its exercise is measured. Returns a Map(exerciseId -> exercise document).
export async function validateWorkoutEntries(entries) {
  const ids = [...new Set(entries.map((e) => String(e.exercise)))];
  const found = await Exercise.find({ _id: { $in: ids }, status: 'published' }).select('name measurementType');
  if (found.length !== ids.length) throw new AppError(422, 'One of the exercises is not available.', 'EXERCISE_NOT_FOUND');

  const byId = new Map(found.map((e) => [String(e._id), e]));
  const messages = [];
  for (const entry of entries) {
    const exercise = byId.get(String(entry.exercise));
    for (const problem of prescriptionProblems(exercise.measurementType, entry)) messages.push(`${exercise.name}: ${problem}`);
  }
  if (messages.length > 0) throw new AppError(422, messages.join('. '), 'WORKOUT_EXERCISE_MISMATCH');
  return byId;
}
