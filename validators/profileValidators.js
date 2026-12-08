import { z } from 'zod';
import {
  ACTIVITY_LEVELS, DIETARY_PREFERENCES, FITNESS_GOALS, HEIGHT_UNITS, SEX_VALUES, VOLUME_UNITS,
  WEIGHT_DIRECTIONS, WEIGHT_UNITS,
} from '../config/userOptions.js';

const isRealDate = (text) => {
  const date = new Date(`${text}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
};

export const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine(isRealDate, 'Enter a real calendar date');

const dateOfBirth = dateKey
  .transform((text) => new Date(`${text}T00:00:00.000Z`))
  .refine((date) => date <= new Date(), 'Date of birth cannot be in the future')
  .refine((date) => new Date().getUTCFullYear() - date.getUTCFullYear() <= 120, 'Enter a realistic date of birth');

// Every profile field is optional, and null means "remove this value".
const profileFields = z
  .object({
    dateOfBirth: dateOfBirth.nullable().optional(),
    sex: z.enum(SEX_VALUES).nullable().optional(),
    heightCm: z.number().min(50).max(250).nullable().optional(),
    weightKg: z.number().min(20).max(500).nullable().optional(),
    activityLevel: z.enum(ACTIVITY_LEVELS).nullable().optional(),
    fitnessGoal: z.enum(FITNESS_GOALS).nullable().optional(),
    weightDirection: z.enum(WEIGHT_DIRECTIONS).nullable().optional(),
    dietaryPreferences: z
      .array(z.enum(DIETARY_PREFERENCES))
      .max(DIETARY_PREFERENCES.length)
      .transform((list) => [...new Set(list)])
      .optional(),
    workoutsPerWeek: z.number().int().min(0).max(14).nullable().optional(),
  })
  .strict();

const preferenceFields = z
  .object({
    weightUnit: z.enum(WEIGHT_UNITS).optional(),
    heightUnit: z.enum(HEIGHT_UNITS).optional(),
    volumeUnit: z.enum(VOLUME_UNITS).optional(),
  })
  .strict();

export const updateProfileBody = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    onboardingCompleted: z.boolean().optional(),
    profile: profileFields.optional(),
    preferences: preferenceFields.optional(),
    today: dateKey.optional(), // the user's local date, see resolveToday
  })
  .strict()
  .refine(
    (b) =>
      b.name !== undefined ||
      b.onboardingCompleted !== undefined ||
      Object.keys(b.profile ?? {}).length > 0 ||
      Object.keys(b.preferences ?? {}).length > 0,
    'Provide at least one field to update'
  );
