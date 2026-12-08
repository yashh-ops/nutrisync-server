import { z } from 'zod';
import { MEAL_TYPES } from '../config/userOptions.js';
import { objectId, paginationQuery } from './common.js';
import { dateKey } from './profileValidators.js';

const name = z.string().trim().min(2, 'Enter a name').max(80, 'Use at most 80 characters');
const servings = z.number().min(0.25, 'Use at least 0.25').max(50, 'Use at most 50');
const mealType = z.enum(MEAL_TYPES);
const hasFields = (body) => Object.keys(body).length > 0;

export const listPlansQuery = z.object({ ...paginationQuery }).strict();
export const createPlanBody = z.object({ name, startDate: dateKey }).strict();
export const updatePlanBody = z.object({ name: name.optional(), startDate: dateKey.optional() }).strict().refine(hasFields, 'Provide at least one field to update');
export const itemParams = z.object({ id: objectId, itemId: objectId }).strict();
export const addItemBody = z.object({ date: dateKey, mealType, recipeId: objectId, servings }).strict();
export const updateItemBody = z
  .object({ servings: servings.optional(), mealType: mealType.optional(), date: dateKey.optional() })
  .strict()
  .refine(hasFields, 'Provide at least one field to update');

export const shoppingListQuery = z
  .object({
    planIds: z
      .string()
      .max(400)
      .transform((text) => [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))])
      .pipe(z.array(objectId).min(1, 'Choose at least one plan').max(10, 'Choose at most 10 plans')),
  })
  .strict();
