import { dietFilter } from '../utils/dietFilter.js';
import Food from '../models/Food.js';
import FoodCategory from '../models/FoodCategory.js';
import { calculateNutrition, resolveQuantity, toPublicFood } from '../services/foodService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex } from '../utils/slugify.js';

// The _id tie-breaker keeps pages stable when many foods share a value.
const SORTS = {
  name: { name: 1, _id: 1 },
  calories_asc: { 'nutrition.calories': 1, name: 1, _id: 1 },
  calories_desc: { 'nutrition.calories': -1, name: 1, _id: 1 },
  protein_desc: { 'nutrition.proteinG': -1, name: 1, _id: 1 },
};

// Only published foods are ever returned here. Drafts are visible to admins only.
async function findPublishedFood(id) {
  const food = await Food.findOne({ _id: id, status: 'published' }).populate('category', 'name slug').lean();
  if (!food) throw new AppError(404, 'Food not found.', 'NOT_FOUND');
  return food;
}

export const listFoods = asyncHandler(async (req, res) => {
  const { page, limit, q, category, cuisine, diet, sort } = req.query;
  const filter = { status: 'published' };

  if (category) {
    const found = await FoodCategory.findOne({ slug: category }).select('_id').lean();
    if (!found) return sendPaginated(res, [], { page, limit, total: 0 });
    filter.category = found._id;
  }
  if (cuisine) filter.cuisine = cuisine;
  const dietMatch = dietFilter(diet);
  if (dietMatch) filter.dietTags = dietMatch;
  // Search text is escaped, so characters like "." or "(" are matched literally.
  if (q) filter.searchText = new RegExp(escapeRegex(q.toLowerCase()));

  const [foods, total] = await Promise.all([
    Food.find(filter).sort(SORTS[sort]).skip((page - 1) * limit).limit(limit).populate('category', 'name slug').lean(),
    Food.countDocuments(filter),
  ]);
  sendPaginated(res, foods.map(toPublicFood), { page, limit, total });
});

export const getFood = asyncHandler(async (req, res) => {
  sendSuccess(res, { food: toPublicFood(await findPublishedFood(req.params.id)) });
});

// GET /foods/:id/nutrition?quantity=150  or  ?servingId=...&count=2
export const calculateFood = asyncHandler(async (req, res) => {
  const food = await findPublishedFood(req.params.id);
  const { quantity, serving } = resolveQuantity(food, req.query);
  sendSuccess(res, {
    food: { id: String(food._id), name: food.name },
    serving: serving ? { id: String(serving._id), label: serving.label, amount: serving.amount, count: req.query.count } : undefined,
    nutrition: calculateNutrition(food, quantity),
  });
});

export const listCategories = asyncHandler(async (req, res) => {
  const [categories, counts] = await Promise.all([
    FoodCategory.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Food.aggregate([{ $match: { status: 'published' } }, { $group: { _id: '$category', count: { $sum: 1 } } }]),
  ]);
  const countById = new Map(counts.map((c) => [String(c._id), c.count]));
  sendSuccess(
    res,
    categories.map((c) => ({
      id: String(c._id), name: c.name, slug: c.slug, description: c.description, foodCount: countById.get(String(c._id)) ?? 0,
    }))
  );
});
