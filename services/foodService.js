import AppError from '../utils/AppError.js';

// Public view of a food: an explicit allowlist, so internal fields never leak. Works on lean objects.
export function toPublicFood(food) {
  return {
    id: String(food._id),
    name: food.name,
    slug: food.slug,
    aliases: food.aliases,
    description: food.description,
    category: food.category?.name ? { id: String(food.category._id), name: food.category.name, slug: food.category.slug } : undefined,
    cuisine: food.cuisine,
    baseUnit: food.baseUnit,
    nutrition: food.nutrition,
    servings: (food.servings ?? []).map((s) => ({ id: String(s._id), label: s.label, amount: s.amount })),
    dietTags: food.dietTags,
    dataSource: { kind: food.dataSource?.kind, notes: food.dataSource?.notes },
    verified: food.verified,
    image: food.image?.url ?? null,
  };
}

// Works out how much of the food (in g or ml) is meant. Either a direct quantity, or N servings.
export function resolveQuantity(food, { quantity, servingId, count }) {
  if (quantity !== undefined) return { quantity, serving: undefined };
  const serving = (food.servings ?? []).find((s) => String(s._id) === servingId);
  if (!serving) throw new AppError(404, 'That serving size does not exist for this food.', 'SERVING_NOT_FOUND');
  return { quantity: Math.round(serving.amount * count * 100) / 100, serving };
}

// One place for the maths, so every screen shows the same numbers for the same food.
// Rounding: calories to whole numbers, everything else to 1 decimal. Unknown optional values stay out.
export function calculateNutrition(food, quantity) {
  const factor = quantity / 100;
  const one = (value) => Math.round(value * factor * 10) / 10;
  const n = food.nutrition;

  const result = {
    quantity,
    unit: food.baseUnit,
    calories: Math.round(n.calories * factor),
    proteinG: one(n.proteinG),
    carbsG: one(n.carbsG),
    fatG: one(n.fatG),
  };
  for (const key of ['fiberG', 'sugarG', 'saturatedFatG']) {
    if (n[key] !== undefined && n[key] !== null) result[key] = one(n[key]);
  }
  if (n.sodiumMg !== undefined && n.sodiumMg !== null) result.sodiumMg = Math.round(n.sodiumMg * factor);
  return result;
}
