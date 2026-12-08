import mongoose from 'mongoose';
import { MEAL_TYPES } from '../config/userOptions.js';

// A copy of nutrition values. fiberG is optional because it may be unknown for a food.
const nutrientSnapshot = new mongoose.Schema(
  {
    calories: { type: Number, required: true, min: 0 },
    proteinG: { type: Number, required: true, min: 0 },
    carbsG: { type: Number, required: true, min: 0 },
    fatG: { type: Number, required: true, min: 0 },
    fiberG: { type: Number, min: 0 },
  },
  { _id: false }
);

// One row per food a user logged. The values are SNAPSHOTS taken at logging time:
// - per100: the food's values per 100 g/ml back then (so editing the quantity later rescales from the same numbers)
// - nutrition: the totals for the logged quantity (what daily totals add up)
// Editing or unpublishing a food later never changes anyone's history.
const mealLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // the user's calendar day
    mealType: { type: String, enum: MEAL_TYPES, required: true },
    food: { type: mongoose.Schema.Types.ObjectId, ref: 'Food', required: true },
    foodName: { type: String, required: true },
    baseUnit: { type: String, enum: ['g', 'ml'], required: true },
    per100: { type: nutrientSnapshot, required: true },
    quantity: { type: Number, required: true, min: 0.1, max: 10000 }, // in g or ml
    // Only for entries logged by serving, so the screen can show "2 x 1 roti" and edit the count.
    servingLabel: String,
    servingAmount: Number,
    servingCount: Number,
    nutrition: { type: nutrientSnapshot, required: true },
  },
  { timestamps: true }
);

mealLogSchema.index({ date: 1, user: 1 }); // admin analytics: who logged something on or after a date
mealLogSchema.index({ user: 1, date: 1, mealType: 1, createdAt: 1 });
mealLogSchema.index({ food: 1 }); // lets us check "has this food been logged?" quickly

export default mongoose.model('MealLog', mealLogSchema);
