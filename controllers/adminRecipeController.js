import Food from '../models/Food.js';
import MealPlan from '../models/MealPlan.js';
import { deleteImage } from '../services/imageService.js';
import MealPlanTemplate from '../models/MealPlanTemplate.js';
import Recipe from '../models/Recipe.js';
import { recordAudit } from '../services/auditService.js';
import { toRecipeSummary } from '../services/recipeService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { escapeRegex, slugify } from '../utils/slugify.js';

const FOOD_FIELDS = 'name baseUnit nutrition status';

async function loadRecipe(id) {
  const recipe = await Recipe.findById(id).populate('ingredients.food', FOOD_FIELDS);
  if (!recipe) throw new AppError(404, 'Recipe not found.', 'NOT_FOUND');
  return recipe;
}

async function assertFoodsExist(ingredients) {
  const ids = [...new Set(ingredients.map((i) => String(i.food)))];
  if ((await Food.countDocuments({ _id: { $in: ids } })) !== ids.length) {
    throw new AppError(422, 'One of the ingredients is not a food in the database.', 'INGREDIENT_NOT_FOUND');
  }
}

const audit = (req, action, recipe, metadata = {}) =>
  recordAudit({ actor: req.admin, req, action, resourceType: 'Recipe', resourceId: recipe._id, metadata: { name: recipe.name, ...metadata } });

const present = (recipe) => ({ ...recipe.toJSON(), nutritionPerServing: toRecipeSummary(recipe).nutritionPerServing });

export const listRecipes = asyncHandler(async (req, res) => {
  const { page, limit, q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (q) filter.searchText = new RegExp(escapeRegex(q.toLowerCase()));
  const [recipes, total] = await Promise.all([
    Recipe.find(filter).sort({ name: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).populate('ingredients.food', FOOD_FIELDS).lean(),
    Recipe.countDocuments(filter),
  ]);
  sendPaginated(res, recipes.map((r) => ({ ...toRecipeSummary(r), status: r.status, updatedAt: r.updatedAt })), { page, limit, total });
});

export const getRecipe = asyncHandler(async (req, res) => {
  sendSuccess(res, { recipe: present(await loadRecipe(req.params.id)) });
});

export const createRecipe = asyncHandler(async (req, res) => {
  await assertFoodsExist(req.body.ingredients);
  const slug = slugify(req.body.name);
  if (!slug) throw new AppError(422, 'The name must contain letters or numbers.', 'VALIDATION_ERROR');
  if (await Recipe.exists({ slug })) throw new AppError(409, 'A recipe with this name already exists.', 'RECIPE_EXISTS');

  const created = await Recipe.create({ ...req.body, slug, status: 'draft', createdBy: req.admin._id, updatedBy: req.admin._id });
  const recipe = await loadRecipe(created._id);
  await audit(req, 'recipe.create', recipe);
  sendSuccess(res, { recipe: present(recipe) }, 'Recipe created', 201);
});

export const updateRecipe = asyncHandler(async (req, res) => {
  const recipe = await loadRecipe(req.params.id);
  if (req.body.ingredients) await assertFoodsExist(req.body.ingredients);
  for (const [key, value] of Object.entries(req.body)) recipe[key] = value; // keys limited by the strict schema
  recipe.updatedBy = req.admin._id;
  await recipe.save();
  const fresh = await loadRecipe(recipe._id);
  await audit(req, 'recipe.update', fresh, { fields: Object.keys(req.body) });
  sendSuccess(res, { recipe: present(fresh) }, 'Recipe updated');
});

// A recipe can only go public when all its ingredient foods are published, so visitors never see "ghost" foods.
export const publishRecipe = asyncHandler(async (req, res) => {
  const recipe = await loadRecipe(req.params.id);
  const unpublished = recipe.ingredients.filter((i) => i.food.status !== 'published').map((i) => i.food.name);
  if (unpublished.length > 0) {
    throw new AppError(422, `Publish these foods first: ${[...new Set(unpublished)].join(', ')}`, 'RECIPE_INGREDIENT_UNPUBLISHED');
  }
  recipe.status = 'published';
  recipe.publishedAt = new Date();
  recipe.updatedBy = req.admin._id;
  await recipe.save();
  await audit(req, 'recipe.publish', recipe);
  sendSuccess(res, { recipe: present(recipe) }, 'Recipe published');
});

export const unpublishRecipe = asyncHandler(async (req, res) => {
  const recipe = await loadRecipe(req.params.id);
  recipe.status = 'draft';
  recipe.updatedBy = req.admin._id;
  await recipe.save();
  await audit(req, 'recipe.unpublish', recipe);
  sendSuccess(res, { recipe: present(recipe) }, 'Recipe unpublished');
});

// Recipes that users have put in a meal plan cannot be deleted (their plans point at them). Unpublish instead.
export const deleteRecipe = asyncHandler(async (req, res) => {
  const recipe = await loadRecipe(req.params.id);
  if (await MealPlan.exists({ 'items.recipe': recipe._id })) {
    throw new AppError(409, 'Users have this recipe in a meal plan. Unpublish it instead of deleting it.', 'RECIPE_IN_USE');
  }
  if (await MealPlanTemplate.exists({ 'items.recipe': recipe._id })) {
    throw new AppError(409, 'An official meal plan template uses this recipe. Remove it from the template first.', 'RECIPE_IN_USE');
  }
  const imageId = recipe.image?.publicId;
  await recipe.deleteOne();
  await deleteImage(imageId); // best effort: removes the picture from Cloudinary too
  await audit(req, 'recipe.delete', recipe);
  sendSuccess(res, {}, 'Recipe deleted');
});
