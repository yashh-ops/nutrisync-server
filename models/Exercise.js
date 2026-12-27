import mongoose from 'mongoose';
import { imageField } from './imageField.js';
import {
  DIFFICULTIES, EQUIPMENT, EXERCISE_CATEGORIES, FOOD_STATUSES, MEASUREMENT_TYPES, MUSCLE_GROUPS,
} from '../config/userOptions.js';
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

const sizeBetween = (min, max, label) => ({ validator: (list) => list.length >= min && list.length <= max, message: `Use ${min} to ${max} ${label}` });

const exerciseSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 80 },
    searchText: { type: String, index: true },
    description: { type: String, trim: true, maxlength: 600 },
    category: { type: String, enum: EXERCISE_CATEGORIES, required: true },
    muscleGroups: { type: [{ type: String, enum: MUSCLE_GROUPS }], validate: sizeBetween(1, 5, 'muscle groups') },
    equipment: { type: [{ type: String, enum: EQUIPMENT }], validate: sizeBetween(1, 4, 'equipment items') }, // ["none"] = bodyweight
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    measurementType: { type: String, enum: MEASUREMENT_TYPES, required: true },
    instructions: { type: [{ type: String, trim: true, minlength: 1, maxlength: 400 }], validate: sizeBetween(1, 15, 'steps') },
    // Optional link to a demonstration image or video. Only https links are accepted; the app shows it as a link,
    // it never embeds third-party content.
    mediaUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      validate: { validator: (url) => !url || /^https:\/\/[^\s]+$/i.test(url), message: 'Use an https link' },
    },
    // A YouTube video ID (11 characters) for an in-app demonstration video. Stored as the ID only; see utils/youtube.js.
    videoId: { type: String, trim: true, validate: { validator: (id) => !id || /^[A-Za-z0-9_-]{11}$/.test(id), message: 'Use a valid YouTube video ID' } },
    image: imageField,
    isSample: { type: Boolean, default: false },
    status: { type: String, enum: FOOD_STATUSES, default: 'draft' },
    publishedAt: Date,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true, toJSON: cleanJson }
);

exerciseSchema.index({ status: 1, name: 1 });
exerciseSchema.index({ status: 1, muscleGroups: 1 });
exerciseSchema.index({ status: 1, difficulty: 1 });

exerciseSchema.pre('validate', function () {
  if (!this.slug && this.name) this.slug = slugify(this.name);
  this.searchText = this.name?.toLowerCase();
});

export default mongoose.model('Exercise', exerciseSchema);
