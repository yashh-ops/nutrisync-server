import { z } from 'zod';
import { DIETARY_PREFERENCES, FOOD_BASE_UNITS, FOOD_CUISINES, FOOD_SOURCE_KINDS, FOOD_STATUSES } from '../config/userOptions.js';
import { objectId, paginationQuery } from './common.js';

const searchText = z.string().trim().min(1).max(60);
const slug = z.string().regex(/^[a-z0-9-]{1,80}$/, 'Invalid category');
const unique = (list) => [...new Set(list)];
const hasFields = (body) => Object.keys(body).length > 0;

// ---------- public browsing ----------
export const publicFoodQuery = z
  .object({
    ...paginationQuery,
    q: searchText.optional(),
    category: slug.optional(),
    cuisine: z.enum(FOOD_CUISINES).optional(),
    // diet=vegetarian,gluten_free  (the food must match ALL listed tags)
    diet: z
      .string()
      .max(200)
      .transform((text) => text.split(',').map((t) => t.trim()).filter(Boolean))
      .pipe(z.array(z.enum(DIETARY_PREFERENCES)).max(6))
      .optional(),
    sort: z.enum(['name', 'calories_asc', 'calories_desc', 'protein_desc']).default('name'),
  })
  .strict();

// Either a direct quantity (g or ml), or a serving with a count.
export const nutritionQuery = z
  .object({
    quantity: z.coerce.number().min(0.1, 'Use at least 0.1').max(5000, 'Use at most 5000').optional(),
    servingId: objectId.optional(),
    count: z.coerce.number().min(0.25, 'Use at least 0.25').max(50, 'Use at most 50').optional(),
  })
  .strict()
  .refine((v) => (v.quantity !== undefined) !== (v.servingId !== undefined), 'Provide either quantity, or servingId with count')
  .refine((v) => v.servingId === undefined || v.count !== undefined, { message: 'count is required with servingId', path: ['count'] })
  .refine((v) => v.quantity === undefined || v.count === undefined, { message: 'count only works with servingId', path: ['count'] });

// ---------- admin ----------
const nutrient = (max) => z.number().min(0).max(max);

const nutritionShape = z
  .object({
    calories: nutrient(900),
    proteinG: nutrient(100),
    carbsG: nutrient(100),
    fatG: nutrient(100),
    fiberG: nutrient(100).optional(),
    sugarG: nutrient(100).optional(),
    saturatedFatG: nutrient(100).optional(),
    sodiumMg: nutrient(40000).optional(),
  })
  .strict();

const foodShape = {
  name: z.string().trim().min(2).max(120),
  aliases: z.array(z.string().trim().min(1).max(60)).max(10).transform(unique),
  description: z.string().trim().max(500),
  category: objectId,
  cuisine: z.enum(FOOD_CUISINES),
  baseUnit: z.enum(FOOD_BASE_UNITS),
  nutrition: nutritionShape,
  servings: z
    .array(z.object({ label: z.string().trim().min(1).max(60), amount: z.number().min(0.1).max(5000) }).strict())
    .max(10),
  dietTags: z.array(z.enum(DIETARY_PREFERENCES)).max(6).transform(unique),
  dataSource: z.object({ kind: z.enum(FOOD_SOURCE_KINDS), notes: z.string().trim().max(500).optional() }).strict(),
  verified: z.boolean(),
};

// New foods are always created as drafts; publishing is a separate action with its own permission.
export const createFoodBody = z
  .object({
    name: foodShape.name,
    category: foodShape.category,
    cuisine: foodShape.cuisine,
    nutrition: foodShape.nutrition,
    aliases: foodShape.aliases.default([]),
    description: foodShape.description.optional(),
    baseUnit: foodShape.baseUnit.default('g'),
    servings: foodShape.servings.default([]),
    dietTags: foodShape.dietTags.default([]),
    dataSource: foodShape.dataSource.default({ kind: 'other' }),
    verified: foodShape.verified.default(false),
  })
  .strict();

export const updateFoodBody = z.object(foodShape).partial().strict().refine(hasFields, 'Provide at least one field to update');

export const adminFoodListQuery = z
  .object({
    ...paginationQuery,
    q: searchText.optional(),
    status: z.enum(FOOD_STATUSES).optional(),
    category: objectId.optional(),
  })
  .strict();

const categoryShape = {
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200),
  sortOrder: z.number().int().min(0).max(1000),
};
export const createCategoryBody = z
  .object({ name: categoryShape.name, description: categoryShape.description.optional(), sortOrder: categoryShape.sortOrder.default(0) })
  .strict();
export const updateCategoryBody = z.object(categoryShape).partial().strict().refine(hasFields, 'Provide at least one field to update');
