import { MEAL_TYPES } from '../config/userOptions.js';
import { planDates } from '../utils/dateKeys.js';
import { sumNutrition } from './mealService.js';
import { plannedNutrition } from './recipeService.js';

export const MAX_PLANS_PER_USER = 50;

const itemResponse = (item) => ({
  id: String(item._id),
  date: item.date,
  mealType: item.mealType,
  servings: item.servings,
  available: item.recipe.status === 'published', // false once an admin has unpublished the recipe
  recipe: { id: String(item.recipe._id), name: item.recipe.name, slug: item.recipe.slug, servings: item.recipe.servings, totalMinutes: item.recipe.prepMinutes + item.recipe.cookMinutes, image: item.recipe.image?.url ?? null },
  nutrition: plannedNutrition(item.recipe, item.servings),
});

// A plan always shows its seven days (it is a structure, not history). Totals are what the plan adds up to.
// `plan.items[].recipe` must be populated with its ingredient foods.
export function toPlanResponse(plan) {
  const items = plan.items.filter((i) => i.recipe).map(itemResponse);
  const days = planDates(plan.startDate).map((date) => {
    const dayItems = items.filter((i) => i.date === date);
    const meals = {};
    for (const type of MEAL_TYPES) meals[type] = dayItems.filter((i) => i.mealType === type);
    return { date, meals, totals: sumNutrition(dayItems) };
  });
  return { id: String(plan._id), name: plan.name, startDate: plan.startDate, endDate: days[6].date, itemCount: items.length, days };
}

export const toPlanSummary = (plan) => ({
  id: String(plan._id),
  name: plan.name,
  startDate: plan.startDate,
  endDate: planDates(plan.startDate)[6],
  itemCount: plan.items.length,
});
