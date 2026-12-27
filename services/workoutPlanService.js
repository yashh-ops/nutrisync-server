import { describePrescription, toExerciseCard } from './exerciseService.js';

// `plan.days[].exercises[].exercise` must be populated.
const exerciseCount = (plan) => plan.days.reduce((sum, day) => sum + day.exercises.length, 0);

export const toPlanSummary = (plan) => ({
  id: String(plan._id),
  name: plan.name,
  slug: plan.slug,
  description: plan.description,
  goal: plan.goal,
  difficulty: plan.difficulty,
  weeks: plan.weeks,
  daysPerWeek: plan.days.length,
  exerciseCount: exerciseCount(plan),
  image: plan.image?.url ?? null,
  isSample: Boolean(plan.isSample),
});

export const toPlanDetail = (plan) => ({
  ...toPlanSummary(plan),
  videoId: plan.videoId ?? null,
  days: plan.days.map((day) => ({
    id: String(day._id),
    name: day.name,
    exercises: day.exercises
      .filter((entry) => entry.exercise)
      .map((entry) => ({
        id: String(entry._id),
        exercise: toExerciseCard(entry.exercise),
        sets: entry.sets,
        reps: entry.reps,
        durationSeconds: entry.durationSeconds,
        distanceMeters: entry.distanceMeters,
        restSeconds: entry.restSeconds,
        note: entry.note,
        prescription: describePrescription(entry.exercise.measurementType, entry), // e.g. "3 x 10 reps"
      })),
  })),
});
