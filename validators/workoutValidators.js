import { z } from 'zod';
import { parseYoutubeId } from '../utils/youtube.js';
import {
  DIFFICULTIES, EQUIPMENT, EXERCISE_CATEGORIES, FOOD_STATUSES, MEASUREMENT_TYPES, MUSCLE_GROUPS, WORKOUT_GOALS,
} from '../config/userOptions.js';
import { objectId, paginationQuery } from './common.js';

const searchText = z.string().trim().min(1).max(60);
const unique = (list) => [...new Set(list)];
const hasFields = (body) => Object.keys(body).length > 0;

// ---------- public ----------
export const publicExerciseQuery = z
  .object({
    ...paginationQuery,
    q: searchText.optional(),
    muscle: z.enum(MUSCLE_GROUPS).optional(),
    equipment: z.enum(EQUIPMENT).optional(),
    difficulty: z.enum(DIFFICULTIES).optional(),
    category: z.enum(EXERCISE_CATEGORIES).optional(),
  })
  .strict();

export const publicPlanQuery = z
  .object({ ...paginationQuery, q: searchText.optional(), difficulty: z.enum(DIFFICULTIES).optional(), goal: z.enum(WORKOUT_GOALS).optional() })
  .strict();

// ---------- admin: exercises ----------
const exerciseShape = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(600),
  category: z.enum(EXERCISE_CATEGORIES),
  muscleGroups: z.array(z.enum(MUSCLE_GROUPS)).min(1).max(5).transform(unique),
  equipment: z.array(z.enum(EQUIPMENT)).min(1).max(4).transform(unique),
  difficulty: z.enum(DIFFICULTIES),
  measurementType: z.enum(MEASUREMENT_TYPES),
  instructions: z.array(z.string().trim().min(1).max(400)).min(1).max(15),
  // Empty string clears the link. Only https links are accepted.
  // A YouTube link or ID typed by an admin. Stored as the normalised 11-character ID only ('' removes the video).
  videoId: z.union([
    z.literal(''),
    z.string().trim().max(300).transform((value, ctx) => {
      const id = parseYoutubeId(value);
      if (!id) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Use a YouTube link or the 11-character video ID' });
        return z.NEVER;
      }
      return id;
    }),
  ]),
  mediaUrl: z.union([z.literal(''), z.string().trim().url('Enter a valid link').max(500).refine((u) => u.startsWith('https://'), 'Use an https link')]),
};

export const createExerciseBody = z
  .object({
    name: exerciseShape.name,
    category: exerciseShape.category,
    muscleGroups: exerciseShape.muscleGroups,
    equipment: exerciseShape.equipment,
    difficulty: exerciseShape.difficulty,
    measurementType: exerciseShape.measurementType,
    instructions: exerciseShape.instructions,
    description: exerciseShape.description.optional(),
    mediaUrl: exerciseShape.mediaUrl.optional(),
    videoId: exerciseShape.videoId.optional(),
  })
  .strict();
export const updateExerciseBody = z.object(exerciseShape).partial().strict().refine(hasFields, 'Provide at least one field to update');
export const adminExerciseListQuery = z
  .object({ ...paginationQuery, q: searchText.optional(), status: z.enum(FOOD_STATUSES).optional(), muscle: z.enum(MUSCLE_GROUPS).optional() })
  .strict();

// ---------- admin: workout plans ----------
export const plannedExercise = z
  .object({
    exercise: objectId,
    sets: z.number().int().min(1).max(10),
    reps: z.number().int().min(1).max(100).optional(),
    durationSeconds: z.number().int().min(5).max(7200).optional(),
    distanceMeters: z.number().int().min(10).max(100000).optional(),
    restSeconds: z.number().int().min(0).max(600).optional(),
    note: z.string().trim().max(120).optional(),
  })
  .strict();

const planShape = {
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(800),
  goal: z.enum(WORKOUT_GOALS),
  difficulty: z.enum(DIFFICULTIES),
  weeks: z.number().int().min(1).max(52),
  videoId: exerciseShape.videoId, // optional demonstration video, see utils/youtube.js
  days: z
    .array(z.object({ name: z.string().trim().min(1).max(60), exercises: z.array(plannedExercise).min(1).max(20) }).strict())
    .min(1)
    .max(7),
};

export const createPlanBody = z
  .object({ name: planShape.name, goal: planShape.goal, difficulty: planShape.difficulty, weeks: planShape.weeks, days: planShape.days, description: planShape.description.optional(), videoId: planShape.videoId.optional() })
  .strict();
export const updatePlanBody = z.object(planShape).partial().strict().refine(hasFields, 'Provide at least one field to update');
export const adminPlanListQuery = z.object({ ...paginationQuery, q: searchText.optional(), status: z.enum(FOOD_STATUSES).optional() }).strict();
