import { z } from 'zod';
import { DIETARY_PREFERENCES, FOOD_STATUSES, MEAL_TYPES } from '../config/userOptions.js';
import { objectId, paginationQuery } from './common.js';
import { dateKey } from './profileValidators.js';

const hasFields = (body) => Object.keys(body).length > 0;
const unique = (list) => [...new Set(list)];

const item = z
  .object({
    day: z.number().int('Use a whole day number').min(1, 'Use 1 to 7').max(7, 'Use 1 to 7'),
    mealType: z.enum(MEAL_TYPES),
    recipeId: objectId,
    servings: z.number().min(0.25, 'Use at least 0.25').max(50, 'Use at most 50'),
  })
  .strict();

const items = z.array(item).max(60, 'Use at most 60 items').superRefine((list, ctx) => {
  const seen = new Set();
  list.forEach((i, index) => {
    const key = `${i.day}|${i.mealType}|${i.recipeId}`;
    if (seen.has(key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [index], message: 'The same recipe is already in this meal' });
    seen.add(key);
  });
});

const shape = {
  name: z.string().trim().min(2, 'Enter a name').max(80, 'Use at most 80 characters'),
  description: z.string().trim().max(500, 'Use at most 500 characters'),
  dietTags: z.array(z.enum(DIETARY_PREFERENCES)).max(DIETARY_PREFERENCES.length).transform(unique),
  items,
};

// New templates are always drafts; publishing is a separate action with its own permission.
export const createTemplateBody = z.object({ name: shape.name, description: shape.description.default(''), dietTags: shape.dietTags.default([]), items: shape.items.default([]) }).strict();
export const updateTemplateBody = z.object({ name: shape.name.optional(), description: shape.description.optional(), dietTags: shape.dietTags.optional(), items: shape.items.optional() }).strict().refine(hasFields, 'Provide at least one field to update');

export const adminTemplateListQuery = z.object({ ...paginationQuery, q: z.string().trim().min(1).max(60).optional(), status: z.enum(FOOD_STATUSES).optional() }).strict();
export const publicTemplateListQuery = z
  .object({
    ...paginationQuery,
    diet: z.string().max(200).transform((t) => t.split(',').map((x) => x.trim()).filter(Boolean)).pipe(z.array(z.enum(DIETARY_PREFERENCES)).max(6)).optional(),
  })
  .strict();

// What a user sends to copy a template into their own plan.
export const copyTemplateBody = z.object({ templateId: objectId, startDate: dateKey, name: z.string().trim().min(2).max(80).optional() }).strict();
