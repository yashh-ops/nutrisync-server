import mongoose from 'mongoose';
import { imageField } from './imageField.js';
import { DIETARY_PREFERENCES, FOOD_CUISINES, FOOD_STATUSES, MEAL_TYPES } from '../config/userOptions.js';
import { slugify } from '../utils/slugify.js';

const cleanJson = {
  transform(doc, ret) {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    delete ret.searchText;
    return ret;
  },
};

// An ingredient points at a Food and says how much (in that food's g or ml). Nutrition is NEVER stored on the
// recipe: it is calculated from the foods every time, so it always matches the food database.
const ingredientSchema = new mongoose.Schema(
  {
    food: { type: mongoose.Schema.Types.ObjectId, ref: 'Food', required: true },
    quantity: { type: Number, required: true, min: 0.1, max: 10000 },
    note: { type: String, trim: true, maxlength: 80 }, // e.g. "finely chopped"
  },
  { toJSON: cleanJson }
);

const sizeBetween = (min, max, label) => ({ validator: (list) => list.length >= min && list.length <= max, message: `Use ${min} to ${max} ${label}` });
const wholeMinutes = { type: Number, required: true, min: 0, max: 1440, validate: { validator: Number.isInteger, message: 'Use whole minutes' } };

const recipeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 80 },
    searchText: { type: String, index: true },
    description: { type: String, trim: true, maxlength: 1000 },
    cuisine: { type: String, enum: FOOD_CUISINES, required: true },
    mealTypes: { type: [{ type: String, enum: MEAL_TYPES }], validate: sizeBetween(1, 4, 'meal types') },
    servings: { type: Number, required: true, min: 1, max: 50, validate: { validator: Number.isInteger, message: 'Use a whole number of servings' } },
    prepMinutes: wholeMinutes,
    cookMinutes: wholeMinutes,
    ingredients: { type: [ingredientSchema], validate: sizeBetween(1, 40, 'ingredients') },
    steps: { type: [{ type: String, trim: true, minlength: 1, maxlength: 500 }], validate: sizeBetween(1, 30, 'steps') },
    dietTags: { type: [{ type: String, enum: DIETARY_PREFERENCES }], default: [] }, // editorial, like foods
    image: imageField,
    isSample: { type: Boolean, default: false }, // true for development seed content (never real, reviewed content)
    status: { type: String, enum: FOOD_STATUSES, default: 'draft' },
    publishedAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true, toJSON: cleanJson }
);

recipeSchema.index({ status: 1, name: 1 });
recipeSchema.index({ status: 1, mealTypes: 1 });
recipeSchema.index({ 'ingredients.food': 1 }); // "is this food used in a recipe?"

recipeSchema.pre('validate', function () {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  this.searchText = this.name?.toLowerCase();
});

export default mongoose.model('Recipe', recipeSchema);
