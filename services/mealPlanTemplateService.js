import { MEAL_TYPES } from '../config/userOptions.js';
import { sumNutrition } from './mealService.js';
import { plannedNutrition } from './recipeService.js';

// Populate `items.recipe` with its ingredient foods before calling these.
const itemResponse = (item) => ({
  id: String(item._id),
  day: item.day,
  mealType: item.mealType,
  servings: item.servings,
  available: item.recipe.status === 'published', // false once an admin has unpublished the recipe
  recipe: { id: String(item.recipe._id), name: item.recipe.name, servings: item.recipe.servings, totalMinutes: item.recipe.prepMinutes + item.recipe.cookMinutes, image: item.recipe.image?.url ?? null },
  nutrition: plannedNutrition(item.recipe, item.servings),
});

export function toTemplateResponse(template) {
  const items = template.items.filter((i) => i.recipe).map(itemResponse);
  const days = [1, 2, 3, 4, 5, 6, 7].map((day) => {
    const dayItems = items.filter((i) => i.day === day);
    const meals = {};
    for (const type of MEAL_TYPES) meals[type] = dayItems.filter((i) => i.mealType === type);
    return { day, meals, totals: sumNutrition(dayItems) };
  });
  const filledDays = days.filter((d) => d.totals.calories > 0);
  const averageDailyCalories = filledDays.length ? Math.round(filledDays.reduce((sum, d) => sum + d.totals.calories, 0) / filledDays.length) : 0;
  return {
    id: String(template._id), name: template.name, slug: template.slug, description: template.description, dietTags: template.dietTags,
    image: template.image?.url ?? null, status: template.status, itemCount: items.length, averageDailyCalories, days,
  };
}

// For lists: no per-item detail, but the calorie average needs the populated recipes.
export function toTemplateSummary(template) {
  const { id, name, slug, description, dietTags, image, status, itemCount, averageDailyCalories } = toTemplateResponse(template);
  return { id, name, slug, description, dietTags, image, status, itemCount, averageDailyCalories, updatedAt: template.updatedAt };
}

export const RECIPE_POPULATE = { path: 'items.recipe', populate: { path: 'ingredients.food', select: 'name baseUnit nutrition status' } };
