import { dietFilter } from '../utils/dietFilter.js';
import Recipe from '../models/Recipe.js';
import { toRecipeDetail, toRecipeSummary } from '../services/recipeService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex } from '../utils/slugify.js';

// Public: only published recipes. Nutrition is calculated from the ingredient foods on every request.
const FOOD_FIELDS = 'name baseUnit nutrition';

export const listRecipes = asyncHandler(async (req, res) => {
  const { page, limit, q, mealType, cuisine, diet } = req.query;
  const filter = { status: 'published' };
  if (mealType) filter.mealTypes = mealType;
  if (cuisine) filter.cuisine = cuisine;
  const dietMatch = dietFilter(diet);
  if (dietMatch) filter.dietTags = dietMatch;
  if (q) filter.searchText = new RegExp(escapeRegex(q.toLowerCase()));

  const [recipes, total] = await Promise.all([
    Recipe.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).populate('ingredients.food', FOOD_FIELDS).lean(),
    Recipe.countDocuments(filter),
  ]);
  sendPaginated(res, recipes.map(toRecipeSummary), { page, limit, total });
});

// ?servings=N scales ingredient amounts (nutrition per serving does not change).
export const getRecipe = asyncHandler(async (req, res) => {
  const recipe = await Recipe.findOne({ _id: req.params.id, status: 'published' }).populate('ingredients.food', FOOD_FIELDS).lean();
  if (!recipe) throw new AppError(404, 'Recipe not found.', 'NOT_FOUND');
  sendSuccess(res, { recipe: toRecipeDetail(recipe, req.query.servings ?? recipe.servings) });
});
