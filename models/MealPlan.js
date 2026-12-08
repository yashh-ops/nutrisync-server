import mongoose from 'mongoose';
import { MEAL_TYPES } from '../config/userOptions.js';

// A user's own weekly plan: seven days starting on startDate. Official published recipes are referenced, never copied,
// so user plans stay separate from official content.
const planItemSchema = new mongoose.Schema({
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  mealType: { type: String, enum: MEAL_TYPES, required: true },
  recipe: { type: mongoose.Schema.Types.ObjectId, ref: 'Recipe', required: true },
  servings: { type: Number, required: true, min: 0.25, max: 50 }, // how many servings are planned to be eaten
});

const mealPlanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    items: { type: [planItemSchema], validate: { validator: (list) => list.length <= 100, message: 'A plan can have at most 100 items' } },
  },
  { timestamps: true }
);

mealPlanSchema.index({ user: 1, startDate: -1 });
mealPlanSchema.index({ 'items.recipe': 1 }); // "is this recipe used in a plan?"

export default mongoose.model('MealPlan', mealPlanSchema);
