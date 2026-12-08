import { z } from 'zod';
import { MEAL_TYPES } from '../config/userOptions.js';
import { objectId } from './common.js';
import { dateKey } from './profileValidators.js';

const quantity = z.number().min(0.1, 'Use at least 0.1').max(10000, 'Use at most 10000');
const count = z.number().min(0.25, 'Use at least 0.25').max(50, 'Use at most 50');
const mealType = z.enum(MEAL_TYPES);

export const recentQuery = z.object({ limit: z.coerce.number().int().min(1).max(20).default(10) }).strict();

export const dayQuery = z.object({ date: dateKey.optional() }).strict();

// Either a direct quantity (g or ml), or a serving with a count.
export const addEntryBody = z
  .object({
    date: dateKey,
    mealType,
    foodId: objectId,
    quantity: quantity.optional(),
    servingId: objectId.optional(),
    count: count.optional(),
  })
  .strict()
  .refine((v) => (v.quantity !== undefined) !== (v.servingId !== undefined), 'Provide either quantity, or servingId with count')
  .refine((v) => v.servingId === undefined || v.count !== undefined, { message: 'count is required with servingId', path: ['count'] })
  .refine((v) => v.quantity === undefined || v.count === undefined, { message: 'count only works with servingId', path: ['count'] });

// Change the amount (quantity in g/ml, or count for entries logged by serving) and/or the meal.
export const updateEntryBody = z
  .object({ quantity: quantity.optional(), count: count.optional(), mealType: mealType.optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update')
  .refine((v) => v.quantity === undefined || v.count === undefined, 'Send either quantity or count, not both');

export const summaryQuery = z
  .object({ from: dateKey, to: dateKey })
  .strict()
  .refine((v) => v.from <= v.to, { message: '"from" must not be after "to"', path: ['from'] })
  .refine((v) => (Date.parse(`${v.to}T00:00:00Z`) - Date.parse(`${v.from}T00:00:00Z`)) / 86400000 <= 62, {
    message: 'Choose a range of at most 62 days',
    path: ['to'],
  });
