import mongoose from 'mongoose';
import { imageField } from './imageField.js';
import { DIETARY_PREFERENCES, FOOD_STATUSES, MEAL_TYPES } from '../config/userOptions.js';

// An official, admin-managed weekly plan that users can copy. It has day numbers 1-7 instead of dates; copying turns
// them into real dates. Recipes are referenced (never copied), so nutrition always matches the food database.
const templateItemSchema = new mongoose.Schema({
  day: { type: Number, required: true, min: 1, max: 7, validate: { validator: Number.isInteger, message: 'Use a whole day number' } },
  mealType: { type: String, enum: MEAL_TYPES, required: true },
  recipe: { type: mongoose.Schema.Types.ObjectId, ref: 'Recipe', required: true },
  servings: { type: Number, required: true, min: 0.25, max: 50 },
});

const mealPlanTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    dietTags: { type: [{ type: String, enum: DIETARY_PREFERENCES }], default: [] },
    items: { type: [templateItemSchema], validate: { validator: (list) => list.length <= 60, message: 'A template can have at most 60 items' } },
    image: imageField,
    status: { type: String, enum: FOOD_STATUSES, default: 'draft', index: true },
    publishedAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  {
    timestamps: true,
    toJSON: { transform(doc, ret) { ret.id = ret._id; delete ret._id; delete ret.__v; return ret; } },
  }
);

mealPlanTemplateSchema.index({ 'items.recipe': 1 }); // "is this recipe used in a template?"

export default mongoose.model('MealPlanTemplate', mealPlanTemplateSchema);
