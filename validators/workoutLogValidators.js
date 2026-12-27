import { z } from 'zod';
import { objectId, paginationQuery } from './common.js';
import { dateKey } from './profileValidators.js';
import { plannedExercise } from './workoutValidators.js';

const hasFields = (body) => Object.keys(body).length > 0;
const name = z.string().trim().min(2, 'Enter a name').max(80, 'Use at most 80 characters');

// ---------- user's own workouts ----------
export const createMyWorkoutBody = z.object({ name, exercises: z.array(plannedExercise).min(1).max(30) }).strict();
export const updateMyWorkoutBody = z.object({ name: name.optional(), exercises: z.array(plannedExercise).min(1).max(30).optional() }).strict().refine(hasFields, 'Provide at least one field to update');
export const fromPlanBody = z.object({ planId: objectId, dayId: objectId }).strict();

// ---------- sessions ----------
export const startSessionBody = z
  .object({
    date: dateKey,
    from: z.discriminatedUnion('type', [
      z.object({ type: z.literal('plan'), planId: objectId, dayId: objectId }).strict(),
      z.object({ type: z.literal('custom'), workoutId: objectId }).strict(),
      z.object({ type: z.literal('freeform'), name: z.string().trim().min(1).max(120).optional() }).strict(),
    ]).default({ type: 'freeform' }), // no starting point means an empty workout
  })
  .strict();

const loggedSet = z
  .object({
    reps: z.number().int().min(1).max(1000).optional(),
    weightKg: z.number().min(0).max(1000).optional(),
    durationSeconds: z.number().int().min(1).max(86400).optional(),
    distanceMeters: z.number().min(1).max(1000000).optional(),
    completed: z.boolean(),
  })
  .strict();

export const sessionEntryParams = z.object({ id: objectId, entryId: objectId }).strict();
export const setsBody = z.object({ sets: z.array(loggedSet).max(20) }).strict();
export const addExerciseBody = z.object({ exerciseId: objectId }).strict();
export const finishBody = z.object({ notes: z.string().trim().max(500).optional() }).strict();

export const listSessionsQuery = z
  .object({ ...paginationQuery, status: z.enum(['in_progress', 'completed']).optional(), from: dateKey.optional(), to: dateKey.optional() })
  .strict();

export const exerciseHistoryParams = z.object({ exerciseId: objectId }).strict();
