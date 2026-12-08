import { z } from 'zod';
import { DIETARY_PREFERENCES, FOOD_CUISINES, FOOD_STATUSES, MEAL_TYPES } from '../config/userOptions.js';
import { objectId, paginationQuery } from './common.js';

const searchText = z.string().trim().min(1).max(60);
const unique = (list) => [...new Set(list)];
const hasFields = (body) => Object.keys(body).length > 0;
const minutes = z.number().int('Use whole minutes').min(0).max(1440);

export const publicRecipeQuery = z
  .object({
    ...paginationQuery,
    q: searchText.optional(),
    mealType: z.enum(MEAL_TYPES).optional(),
    cuisine: z.enum(FOOD_CUISINES).optional(),
    diet: z
      .string()
      .max(200)
      .transform((text) => text.split(',').map((t) => t.trim()).filter(Boolean))
      .pipe(z.array(z.enum(DIETARY_PREFERENCES)).max(6))
      .optional(),
  })
  .strict();

export const recipeDetailQuery = z.object({ servings: z.coerce.number().min(0.25, 'Use at least 0.25').max(100, 'Use at most 100').optional() }).strict();

const ingredient = z
  .object({ food: objectId, quantity: z.number().min(0.1, 'Use at least 0.1').max(10000, 'Use at most 10000'), note: z.string().trim().max(80).optional() })
  .strict();

const recipeShape = {
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000),
  cuisine: z.enum(FOOD_CUISINES),
  mealTypes: z.array(z.enum(MEAL_TYPES)).min(1).max(4).transform(unique),
  servings: z.number().int('Use a whole number of servings').min(1).max(50),
  prepMinutes: minutes,
  cookMinutes: minutes,
  ingredients: z.array(ingredient).min(1).max(40),
  steps: z.array(z.string().trim().min(1).max(500)).min(1).max(30),
  dietTags: z.array(z.enum(DIETARY_PREFERENCES)).max(6).transform(unique),
};

// New recipes are always drafts; publishing is a separate action with its own permission.
export const createRecipeBody = z
  .object({
    name: recipeShape.name,
    cuisine: recipeShape.cuisine,
    mealTypes: recipeShape.mealTypes,
    servings: recipeShape.servings,
    prepMinutes: recipeShape.prepMinutes,
    cookMinutes: recipeShape.cookMinutes,
    ingredients: recipeShape.ingredients,
    steps: recipeShape.steps,
    description: recipeShape.description.optional(),
    dietTags: recipeShape.dietTags.default([]),
  })
  .strict();

export const updateRecipeBody = z.object(recipeShape).partial().strict().refine(hasFields, 'Provide at least one field to update');

export const adminRecipeListQuery = z
  .object({ ...paginationQuery, q: searchText.optional(), status: z.enum(FOOD_STATUSES).optional() })
  .strict();
