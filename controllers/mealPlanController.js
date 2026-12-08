import MealPlan from '../models/MealPlan.js';
import Recipe from '../models/Recipe.js';
import { MAX_PLANS_PER_USER, toPlanResponse, toPlanSummary } from '../services/mealPlanService.js';
import { buildShoppingList } from '../services/recipeService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { addDaysKey, diffDaysKey, planDates } from '../utils/dateKeys.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

// Every query includes the signed-in user's id, so nobody can see or change another user's plans.
async function loadOwnPlan(req) {
  const plan = await MealPlan.findOne({ _id: req.params.id, user: req.user._id });
  if (!plan) throw new AppError(404, 'Meal plan not found.', 'NOT_FOUND');
  return plan;
}

const populateRecipes = (plan) =>
  plan.populate({ path: 'items.recipe', populate: { path: 'ingredients.food', select: 'name baseUnit nutrition' } });

function assertDateInPlan(plan, date) {
  if (!planDates(plan.startDate).includes(date)) {
    throw new AppError(422, 'That date is outside this plan (a plan covers seven days).', 'DATE_OUTSIDE_PLAN');
  }
}

export const listPlans = asyncHandler(async (req, res) => {
  const { page, limit } = req.query;
  const filter = { user: req.user._id };
  const [plans, total] = await Promise.all([
    MealPlan.find(filter).sort({ startDate: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    MealPlan.countDocuments(filter),
  ]);
  sendPaginated(res, plans.map(toPlanSummary), { page, limit, total });
});

export const createPlan = asyncHandler(async (req, res) => {
  if ((await MealPlan.countDocuments({ user: req.user._id })) >= MAX_PLANS_PER_USER) {
    throw new AppError(422, `You can have up to ${MAX_PLANS_PER_USER} plans. Delete one first.`, 'PLAN_LIMIT');
  }
  const plan = await MealPlan.create({ user: req.user._id, name: req.body.name, startDate: req.body.startDate, items: [] });
  sendSuccess(res, { plan: toPlanResponse(await populateRecipes(plan)) }, 'Plan created', 201);
});

export const getPlan = asyncHandler(async (req, res) => {
  const plan = await populateRecipes(await loadOwnPlan(req));
  sendSuccess(res, { plan: toPlanResponse(plan) });
});

// Changing the start date moves every item by the same number of days.
export const updatePlan = asyncHandler(async (req, res) => {
  const plan = await loadOwnPlan(req);
  const { name, startDate } = req.body;
  if (name) plan.name = name;
  if (startDate && startDate !== plan.startDate) {
    const delta = diffDaysKey(startDate, plan.startDate);
    for (const item of plan.items) item.date = addDaysKey(item.date, delta);
    plan.startDate = startDate;
  }
  await plan.save();
  sendSuccess(res, { plan: toPlanResponse(await populateRecipes(plan)) }, 'Plan updated');
});

export const deletePlan = asyncHandler(async (req, res) => {
  const plan = await loadOwnPlan(req);
  await plan.deleteOne();
  sendSuccess(res, {}, 'Plan deleted');
});

export const addItem = asyncHandler(async (req, res) => {
  const plan = await loadOwnPlan(req);
  const { date, mealType, recipeId, servings } = req.body;
  assertDateInPlan(plan, date);
  if (plan.items.length >= 100) throw new AppError(422, 'This plan is full.', 'PLAN_FULL');

  if (!(await Recipe.exists({ _id: recipeId, status: 'published' }))) throw new AppError(404, 'Recipe not found.', 'NOT_FOUND');
  plan.items.push({ date, mealType, recipe: recipeId, servings });
  await plan.save();
  sendSuccess(res, { plan: toPlanResponse(await populateRecipes(plan)) }, 'Added to plan', 201);
});

export const updateItem = asyncHandler(async (req, res) => {
  const plan = await loadOwnPlan(req);
  const item = plan.items.id(req.params.itemId);
  if (!item) throw new AppError(404, 'Plan item not found.', 'NOT_FOUND');
  const { servings, mealType, date } = req.body;
  if (date) {
    assertDateInPlan(plan, date);
    item.date = date;
  }
  if (servings !== undefined) item.servings = servings;
  if (mealType) item.mealType = mealType;
  await plan.save();
  sendSuccess(res, { plan: toPlanResponse(await populateRecipes(plan)) }, 'Plan item updated');
});

export const deleteItem = asyncHandler(async (req, res) => {
  const plan = await loadOwnPlan(req);
  if (!plan.items.id(req.params.itemId)) throw new AppError(404, 'Plan item not found.', 'NOT_FOUND');
  plan.items.pull(req.params.itemId);
  await plan.save();
  sendSuccess(res, { plan: toPlanResponse(await populateRecipes(plan)) }, 'Removed from plan');
});

// One combined, generated list for the selected plans (nothing is stored).
export const getShoppingList = asyncHandler(async (req, res) => {
  const { planIds } = req.query;
  const plans = await MealPlan.find({ _id: { $in: planIds }, user: req.user._id }).populate({
    path: 'items.recipe',
    populate: { path: 'ingredients.food', select: 'name baseUnit category', populate: { path: 'category', select: 'name' } },
  });
  if (plans.length !== planIds.length) throw new AppError(404, 'Meal plan not found.', 'NOT_FOUND');

  const items = plans.flatMap((plan) => plan.items.filter((i) => i.recipe));
  sendSuccess(res, { plans: plans.map((p) => ({ id: String(p._id), name: p.name })), items: buildShoppingList(items) });
});
