import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import { deleteImage } from '../services/imageService.js';
import MealLog from '../models/MealLog.js';
import Recipe from '../models/Recipe.js';
import { recordAudit } from '../services/auditService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex, slugify } from '../utils/slugify.js';

async function loadFood(id) {
  const food = await Food.findById(id).populate('category', 'name slug');
  if (!food) throw new AppError(404, 'Food not found.', 'NOT_FOUND');
  return food;
}

async function assertCategoryExists(id) {
  if (!(await FoodCategory.exists({ _id: id }))) {
    throw new AppError(422, 'That category does not exist.', 'CATEGORY_NOT_FOUND');
  }
}

const audit = (req, action, food, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'Food', resourceId: food._id, metadata: { name: food.name, ...metadata } });

export const listFoods = asyncHandler(async (req, res) => {
  const { page, limit, q, status, category } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (q) filter.searchText = new RegExp(escapeRegex(q.toLowerCase()));

  const [foods, total] = await Promise.all([
    Food.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).populate('category', 'name slug'),
    Food.countDocuments(filter),
  ]);
  sendPaginated(res, foods.map((f) => f.toJSON()), { page, limit, total });
});

export const getFood = asyncHandler(async (req, res) => {
  sendSuccess(res, { food: (await loadFood(req.params.id)).toJSON() });
});

export const createFood = asyncHandler(async (req, res) => {
  const { category, ...fields } = req.body;
  await assertCategoryExists(category);

  const slug = slugify(fields.name);
  if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
  if (await Food.exists({ slug })) throw new AppError(409, 'A food with this name already exists.', 'FOOD_EXISTS');

  // Always starts as a draft; model validation runs the nutrition consistency checks.
  const food = await Food.create({ ...fields, category, slug, status: 'draft', createdBy: req.admin._id, updatedBy: req.admin._id });
  await food.populate('category', 'name slug');
  await audit(req, 'food.create', food);
  sendSuccess(res, { food: food.toJSON() }, 'Food created', 201);
});

export const updateFood = asyncHandler(async (req, res) => {
  const food = await loadFood(req.params.id);
  const body = req.body;
  if (body.category) await assertCategoryExists(body.category);

  for (const [key, value] of Object.entries(body)) {
    if (key === 'nutrition') {
      // Sending nutrition replaces it completely: optional values that are left out become "unknown".
      food.nutrition = { fiberG: undefined, sugarG: undefined, saturatedFatG: undefined, sodiumMg: undefined, ...value };
    } else if (key === 'dataSource') {
      food.dataSource = { notes: undefined, ...value };
    } else {
      food[key] = value; // keys are limited by the strict validation schema
    }
  }
  food.updatedBy = req.admin._id;
  await food.save();
  await food.populate('category', 'name slug');

  await audit(req, 'food.update', food, { fields: Object.keys(body) });
  sendSuccess(res, { food: food.toJSON() }, 'Food updated');
});

export const publishFood = asyncHandler(async (req, res) => {
  const food = await loadFood(req.params.id);
  food.status = 'published';
  food.publishedAt = new Date();
  food.updatedBy = req.admin._id;
  await food.save();
  await audit(req, 'food.publish', food);
  sendSuccess(res, { food: food.toJSON() }, 'Food published');
});

export const unpublishFood = asyncHandler(async (req, res) => {
  const food = await loadFood(req.params.id);
  food.status = 'draft';
  food.updatedBy = req.admin._id;
  await food.save();
  await audit(req, 'food.unpublish', food);
  sendSuccess(res, { food: food.toJSON() }, 'Food unpublished');
});

// A food that users have logged cannot be deleted (their history points at it). Unpublish it instead.
export const deleteFood = asyncHandler(async (req, res) => {
  const food = await loadFood(req.params.id);
  if (await MealLog.exists({ food: food._id })) {
    throw new AppError(409, 'Users have logged this food. Unpublish it instead of deleting it.', 'FOOD_IN_USE');
  }
  if (await Recipe.exists({ 'ingredients.food': food._id })) {
    throw new AppError(409, 'A recipe uses this food. Remove it from the recipe first, or unpublish the food.', 'FOOD_IN_RECIPE');
  }
  const imageId = food.image?.publicId;
  await food.deleteOne();
  await deleteImage(imageId); // best effort: removes the picture from Cloudinary too
  await audit(req, 'food.delete', food);
  sendSuccess(res, {}, 'Food deleted');
});
