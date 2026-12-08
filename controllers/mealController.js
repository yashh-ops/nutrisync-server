import Food from '../models/Food.js';
import MealLog from '../models/MealLog.js';
import { resolveQuantity } from '../services/foodService.js';
import {
  MAX_ENTRIES_PER_DAY, MAX_QUANTITY, assertEntryDate, describeProgress, groupByMeal, per100Of, snapshotFor, sumNutrition, toEntryResponse,
} from '../services/mealService.js';
import { latestTargetOn, todayKey } from '../services/targetService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

const round1 = (n) => Math.round(n * 10) / 10;

// Every query below includes the signed-in user's id, so nobody can read or change another user's meals.
async function loadOwnEntry(req) {
  const entry = await MealLog.findOne({ _id: req.params.id, user: req.user._id });
  if (!entry) throw new AppError(404, 'Meal entry not found.', 'NOT_FOUND');
  return entry;
}

// A whole day: entries by meal, totals, the target that applied that day, and progress against it.
export const getDay = asyncHandler(async (req, res) => {
  const date = req.query.date ?? todayKey(); // any past date can be viewed; only logging is date-limited
  const entries = await MealLog.find({ user: req.user._id, date }).sort({ createdAt: 1 });
  const totals = sumNutrition(entries);
  const target = await latestTargetOn(req.user._id, date);
  const targetJson = target ? target.toJSON() : null;

  // Pictures come from the food records (entries only keep a snapshot of the numbers). A meal's picture is the first
  // logged food that has one, used by the dashboard's meal cards.
  const foodDocs = await Food.find({ _id: { $in: entries.map((e) => e.food) } }).select('image slug');
  const foodImages = new Map(foodDocs.map((f) => [String(f._id), f.image?.url ?? null]));
  const foodSlugs = new Map(foodDocs.map((f) => [String(f._id), f.slug ?? null])); // lets the app find a local picture by slug
  const meals = groupByMeal(entries);
  for (const meal of Object.values(meals)) {
    for (const entry of meal.entries) {
      entry.image = foodImages.get(entry.foodId) ?? null;
      entry.foodSlug = foodSlugs.get(entry.foodId) ?? null;
    }
    meal.image = meal.entries.find((e) => e.image)?.image ?? null;
  }

  sendSuccess(res, {
    date,
    meals,
    totals,
    target: targetJson,
    progress: describeProgress(totals, targetJson),
  });
});

// Foods this person logged lately (newest first, each food once) with the portion used last time, so the app can offer
// "log again" in one tap. Only published foods are offered; the amount is the one the person chose before.
export const getRecent = asyncHandler(async (req, res) => {
  const limit = req.query.limit ?? 10;
  const rows = await MealLog.find({ user: req.user._id })
    .sort({ date: -1, createdAt: -1 })
    .limit(150)
    .select('food foodName baseUnit quantity servingLabel servingAmount servingCount nutrition mealType');
  const picked = [];
  const seen = new Set();
  for (const row of rows) {
    const key = String(row.food);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(row);
    if (picked.length >= limit) break;
  }
  const foods = await Food.find({ _id: { $in: picked.map((r) => r.food) }, status: 'published' }).select('name slug image servings');
  const byId = new Map(foods.map((f) => [String(f._id), f]));
  const items = picked.flatMap((row) => {
    const food = byId.get(String(row.food));
    if (!food) return []; // unpublished or removed since it was logged
    // Entries keep the serving's text, not its id: find the same serving on the food now (if it still exists).
    const serving = row.servingLabel ? food.servings.find((s) => s.label === row.servingLabel && s.amount === row.servingAmount) : null;
    const portion = serving
      ? { servingId: String(serving._id), count: row.servingCount, label: `${row.servingCount} × ${row.servingLabel}` }
      : { quantity: row.quantity, label: `${row.quantity} ${row.baseUnit}` };
    return [{ foodId: String(food._id), name: food.name, slug: food.slug, image: food.image?.url ?? null, mealType: row.mealType, calories: row.nutrition.calories, ...portion }];
  });
  sendSuccess(res, { items });
});

export const addEntry = asyncHandler(async (req, res) => {
  const { date, mealType, foodId, quantity, servingId, count } = req.body;
  assertEntryDate(date);

  const food = await Food.findOne({ _id: foodId, status: 'published' });
  if (!food) throw new AppError(404, 'Food not found.', 'NOT_FOUND');

  const resolved = resolveQuantity(food, { quantity, servingId, count });
  if (resolved.quantity > MAX_QUANTITY) {
    throw new AppError(422, `That is more than ${MAX_QUANTITY} ${food.baseUnit}. Check the amount.`, 'QUANTITY_TOO_LARGE');
  }
  if ((await MealLog.countDocuments({ user: req.user._id, date })) >= MAX_ENTRIES_PER_DAY) {
    throw new AppError(422, 'This day has too many entries.', 'DAY_FULL');
  }

  const per100 = per100Of(food);
  const entry = await MealLog.create({
    user: req.user._id,
    date,
    mealType,
    food: food._id,
    foodName: food.name,
    baseUnit: food.baseUnit,
    per100,
    quantity: resolved.quantity,
    ...(resolved.serving ? { servingLabel: resolved.serving.label, servingAmount: resolved.serving.amount, servingCount: count } : {}),
    nutrition: snapshotFor(per100, food.baseUnit, resolved.quantity),
  });
  sendSuccess(res, { entry: toEntryResponse(entry) }, 'Added to your diary', 201);
});

export const updateEntry = asyncHandler(async (req, res) => {
  const entry = await loadOwnEntry(req);
  const { quantity, count, mealType } = req.body;

  if (count !== undefined) {
    if (!entry.servingAmount) {
      throw new AppError(422, 'This entry was not logged by serving. Send a quantity instead.', 'NOT_SERVING_ENTRY');
    }
    entry.servingCount = count;
    entry.quantity = Math.round(entry.servingAmount * count * 100) / 100;
  } else if (quantity !== undefined) {
    entry.quantity = quantity;
    // A direct amount replaces the serving description.
    entry.servingLabel = undefined;
    entry.servingAmount = undefined;
    entry.servingCount = undefined;
  }
  if (entry.quantity > MAX_QUANTITY) {
    throw new AppError(422, `That is more than ${MAX_QUANTITY} ${entry.baseUnit}. Check the amount.`, 'QUANTITY_TOO_LARGE');
  }
  if (mealType) entry.mealType = mealType;

  // Rescale from the snapshot taken when the food was logged, not from the food's current values.
  entry.nutrition = snapshotFor(entry.per100.toObject(), entry.baseUnit, entry.quantity);
  await entry.save();
  sendSuccess(res, { entry: toEntryResponse(entry) }, 'Entry updated');
});

export const deleteEntry = asyncHandler(async (req, res) => {
  const entry = await loadOwnEntry(req);
  await entry.deleteOne();
  sendSuccess(res, {}, 'Entry removed');
});

// Per-day totals for a date range (max 62 days), using one aggregation. Days with no entries are simply absent.
export const getSummary = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const rows = await MealLog.aggregate([
    { $match: { user: req.user._id, date: { $gte: from, $lte: to } } },
    {
      $group: {
        _id: '$date',
        calories: { $sum: '$nutrition.calories' },
        proteinG: { $sum: '$nutrition.proteinG' },
        carbsG: { $sum: '$nutrition.carbsG' },
        fatG: { $sum: '$nutrition.fatG' },
        fiberG: { $sum: '$nutrition.fiberG' },
        entryCount: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  sendSuccess(res, {
    from,
    to,
    days: rows.map((r) => ({
      date: r._id,
      calories: Math.round(r.calories),
      proteinG: round1(r.proteinG),
      carbsG: round1(r.carbsG),
      fatG: round1(r.fatG),
      fiberG: round1(r.fiberG),
      entryCount: r.entryCount,
    })),
  });
});
