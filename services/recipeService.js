import { MEAL_TYPES } from '../config/userOptions.js';

const round1 = (n) => Math.round(n * 10) / 10;

// Nutrition from ingredients ({ food: { baseUnit, nutrition }, quantity }), calculated every time from the foods.
// - raw values are added up first and rounded once at the end (calories whole, others 1 decimal)
// - fibre is reported only when EVERY ingredient has it recorded; otherwise it is left out (never a partial number)
export function calculateRecipeNutrition(ingredients, servings) {
  const sum = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
  let fiberKnown = true;
  for (const { food, quantity } of ingredients) {
    const factor = quantity / 100;
    const n = food.nutrition;
    sum.calories += n.calories * factor;
    sum.proteinG += n.proteinG * factor;
    sum.carbsG += n.carbsG * factor;
    sum.fatG += n.fatG * factor;
    if (n.fiberG === undefined || n.fiberG === null) fiberKnown = false;
    else sum.fiberG += n.fiberG * factor;
  }
  const shape = (divisor) => {
    const out = {
      calories: Math.round(sum.calories / divisor),
      proteinG: round1(sum.proteinG / divisor),
      carbsG: round1(sum.carbsG / divisor),
      fatG: round1(sum.fatG / divisor),
    };
    if (fiberKnown) out.fiberG = round1(sum.fiberG / divisor);
    return out;
  };
  return { perServing: shape(servings), total: shape(1), fiberKnown };
}

// Ingredient amounts for a different number of servings (proportional).
export const scaleQuantity = (quantity, recipeServings, wantedServings) => round1((quantity * wantedServings) / recipeServings);

export function toIngredientResponse(ingredient, recipeServings, wantedServings) {
  const food = ingredient.food;
  return {
    id: String(ingredient._id),
    foodId: String(food._id),
    name: food.name,
    baseUnit: food.baseUnit,
    quantity: scaleQuantity(ingredient.quantity, recipeServings, wantedServings),
    note: ingredient.note,
  };
}

const summarise = (recipe) => ({
  id: String(recipe._id),
  name: recipe.name,
  slug: recipe.slug,
  description: recipe.description,
  cuisine: recipe.cuisine,
  mealTypes: recipe.mealTypes,
  servings: recipe.servings,
  prepMinutes: recipe.prepMinutes,
  cookMinutes: recipe.cookMinutes,
  totalMinutes: recipe.prepMinutes + recipe.cookMinutes,
  dietTags: recipe.dietTags,
  image: recipe.image?.url ?? null,
  isSample: Boolean(recipe.isSample),
});

// For lists. `recipe.ingredients[].food` must be populated.
export function toRecipeSummary(recipe) {
  return { ...summarise(recipe), nutritionPerServing: calculateRecipeNutrition(recipe.ingredients, recipe.servings).perServing };
}

// For the detail page, optionally scaled to `servings`.
export function toRecipeDetail(recipe, servings = recipe.servings) {
  const nutrition = calculateRecipeNutrition(recipe.ingredients, recipe.servings);
  return {
    ...summarise(recipe),
    servings: recipe.servings,
    selectedServings: servings,
    ingredients: recipe.ingredients.map((i) => toIngredientResponse(i, recipe.servings, servings)),
    steps: recipe.steps,
    // Per-serving values never change with scaling; the total is for the selected number of servings.
    nutritionPerServing: nutrition.perServing,
    nutritionTotal: scaleNutrition(nutrition.perServing, servings),
    fiberKnown: nutrition.fiberKnown,
  };
}

// Per-serving nutrition multiplied by a number of servings (calories whole, the rest 1 decimal).
function scaleNutrition(perServing, servings) {
  const out = {};
  for (const [key, value] of Object.entries(perServing)) out[key] = key === 'calories' ? Math.round(value * servings) : round1(value * servings);
  return out;
}

// What a planned item contributes: per-serving nutrition x planned servings.
export function plannedNutrition(recipe, servings) {
  return scaleNutrition(calculateRecipeNutrition(recipe.ingredients, recipe.servings).perServing, servings);
}

// One combined shopping list from planned items ({ recipe (populated), servings }).
// Each recipe's ingredients are scaled to the planned servings, then identical foods are added together.
export function buildShoppingList(items) {
  const byFood = new Map();
  for (const { recipe, servings } of items) {
    for (const ingredient of recipe.ingredients) {
      const food = ingredient.food;
      const key = String(food._id);
      const amount = (ingredient.quantity * servings) / recipe.servings;
      const row = byFood.get(key) ?? { foodId: key, name: food.name, category: food.category?.name ?? 'Other', unit: food.baseUnit, quantity: 0 };
      row.quantity += amount;
      byFood.set(key, row);
    }
  }
  return [...byFood.values()]
    .map((row) => ({ ...row, quantity: round1(row.quantity) }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

export const MEAL_ORDER = MEAL_TYPES;
