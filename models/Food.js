import mongoose from 'mongoose';
import { imageField } from './imageField.js';
import { DIETARY_PREFERENCES, FOOD_BASE_UNITS, FOOD_CUISINES, FOOD_SOURCE_KINDS, FOOD_STATUSES } from '../config/userOptions.js';
import { nutritionProblems } from '../services/foodRules.js';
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

const per100 = (max, required = true) => ({ type: Number, required, min: 0, max });

// A way to measure this food, e.g. { label: "1 medium roti", amount: 40 } where amount is grams (or ml).
const servingSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    amount: { type: Number, required: true, min: 0.1, max: 5000 },
  },
  { toJSON: cleanJson }
);

const foodSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 80 },
    aliases: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      default: [],
      validate: { validator: (list) => list.length <= 10, message: 'Use at most 10 aliases' },
    },
    searchText: { type: String, index: true }, // lowercase name + aliases, used by search
    description: { type: String, trim: true, maxlength: 500 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodCategory', required: true, index: true },
    cuisine: { type: String, enum: FOOD_CUISINES, required: true },

    // Values below are per 100 g or per 100 ml, depending on baseUnit. fiberG and the extras are optional (unknown).
    baseUnit: { type: String, enum: FOOD_BASE_UNITS, default: 'g' },
    nutrition: {
      calories: per100(900),
      proteinG: per100(100),
      carbsG: per100(100),
      fatG: per100(100),
      fiberG: per100(100, false),
      sugarG: per100(100, false),
      saturatedFatG: per100(100, false),
      sodiumMg: per100(40000, false),
    },
    servings: { type: [servingSchema], default: [] },

    // Diets this food suits (editorial tags set by admins; always check labels for allergies).
    dietTags: { type: [{ type: String, enum: DIETARY_PREFERENCES }], default: [] },

    dataSource: {
      kind: { type: String, enum: FOOD_SOURCE_KINDS, default: 'other' },
      notes: { type: String, trim: true, maxlength: 500 },
    },
    verified: { type: Boolean, default: false },

    image: imageField,

    status: { type: String, enum: FOOD_STATUSES, default: 'draft' },
    publishedAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true, toJSON: cleanJson }
);

foodSchema.index({ status: 1, name: 1 });
foodSchema.index({ status: 1, cuisine: 1 });

foodSchema.pre('validate', function () {
  if (!this.slug && this.name) this.slug = slugify(this.name); // slug is set once and never changes on rename
  this.searchText = [this.name, ...(this.aliases ?? [])].join(' ').toLowerCase();

  if (this.nutrition) {
    for (const message of nutritionProblems(this.nutrition)) this.invalidate('nutrition', message);
  }
  // Sample data can never be marked as verified.
  if (this.verified && (this.dataSource?.kind === 'sample' || !this.dataSource?.notes)) {
    this.invalidate('verified', 'Verified foods need a real data source with notes (not "sample").');
  }
});

export default mongoose.model('Food', foodSchema);
