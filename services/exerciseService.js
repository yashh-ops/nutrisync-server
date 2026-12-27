import { DIFFICULTIES } from '../config/userOptions.js';

// Public view of an exercise: an explicit allowlist, so internal fields never leak. Works on lean objects.
export const toPublicExercise = (exercise) => ({
  id: String(exercise._id),
  name: exercise.name,
  slug: exercise.slug,
  description: exercise.description,
  category: exercise.category,
  muscleGroups: exercise.muscleGroups,
  equipment: exercise.equipment,
  difficulty: exercise.difficulty,
  measurementType: exercise.measurementType,
  instructions: exercise.instructions,
  mediaUrl: exercise.mediaUrl,
  videoId: exercise.videoId ?? null,
  image: exercise.image?.url ?? null,
  isSample: Boolean(exercise.isSample),
});

// A short card for lists and for "alternatives".
export const toExerciseCard = (exercise) => ({
  id: String(exercise._id),
  name: exercise.name,
  category: exercise.category,
  muscleGroups: exercise.muscleGroups,
  equipment: exercise.equipment,
  difficulty: exercise.difficulty,
  measurementType: exercise.measurementType,
  image: exercise.image?.url ?? null,
});

// Alternatives are suggested by rule, not hand-picked, so they stay valid when the library changes:
// - same category and at least one shared muscle group
// - ranked by: more shared muscle groups, then the same way of measuring, then different equipment
//   (a real alternative when you lack a tool), then closer difficulty, then name.
export function rankAlternatives(exercise, candidates, limit = 6) {
  const own = new Set(exercise.muscleGroups);
  const ownEquipment = new Set(exercise.equipment);
  const rank = (d) => DIFFICULTIES.indexOf(d);

  return candidates
    .filter((c) => String(c._id) !== String(exercise._id) && c.category === exercise.category)
    .map((c) => {
      const overlap = c.muscleGroups.filter((m) => own.has(m)).length;
      const differentEquipment = !c.equipment.some((e) => ownEquipment.has(e));
      const score = overlap * 10 + (c.measurementType === exercise.measurementType ? 5 : 0) + (differentEquipment ? 3 : 0) - Math.abs(rank(c.difficulty) - rank(exercise.difficulty));
      return { c, overlap, score };
    })
    .filter(({ overlap }) => overlap > 0)
    .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name))
    .slice(0, limit)
    .map(({ c }) => c);
}

// Which of reps / durationSeconds / distanceMeters a plan entry may use, by how the exercise is measured.
//   reps, weight_reps -> reps          time -> durationSeconds          distance -> distanceMeters (durationSeconds optional)
export function prescriptionProblems(measurementType, entry) {
  const problems = [];
  const has = (key) => entry[key] !== undefined && entry[key] !== null;

  if (measurementType === 'reps' || measurementType === 'weight_reps') {
    if (!has('reps')) problems.push('needs reps');
    if (has('durationSeconds') || has('distanceMeters')) problems.push('should not have a duration or distance');
  } else if (measurementType === 'time') {
    if (!has('durationSeconds')) problems.push('needs a duration');
    if (has('reps') || has('distanceMeters')) problems.push('should not have reps or a distance');
  } else if (measurementType === 'distance') {
    if (!has('distanceMeters')) problems.push('needs a distance');
    if (has('reps')) problems.push('should not have reps');
  }
  return problems;
}

// "3 x 10 reps", "3 x 30 s", "1 x 2 km (about 15 min)"
export function describePrescription(measurementType, entry) {
  const sets = `${entry.sets} x`;
  if (measurementType === 'time') return `${sets} ${entry.durationSeconds} s`;
  if (measurementType === 'distance') {
    const km = entry.distanceMeters >= 1000 ? `${entry.distanceMeters / 1000} km` : `${entry.distanceMeters} m`;
    return `${sets} ${km}${entry.durationSeconds ? ` (about ${Math.round(entry.durationSeconds / 60)} min)` : ''}`;
  }
  return `${sets} ${entry.reps} reps`;
}
