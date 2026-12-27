import mongoose from 'mongoose';
import { imageField } from './imageField.js';
import { DIFFICULTIES, FOOD_STATUSES, WORKOUT_GOALS } from '../config/userOptions.js';
import { slugify } from '../utils/slugify.js';

const cleanJson = {
  transform(doc, ret) {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
};

const whole = (min, max) => ({ type: Number, min, max, validate: { validator: Number.isInteger, message: 'Use a whole number' } });

// What to do for one exercise on one day. Which of reps / durationSeconds / distanceMeters applies depends on the
// exercise's measurement type (checked by services/exerciseService.js when an admin saves the plan).
export const plannedExerciseSchema = new mongoose.Schema(
  {
    exercise: { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise', required: true },
    sets: { ...whole(1, 10), required: true },
    reps: whole(1, 100),
    durationSeconds: whole(5, 7200),
    distanceMeters: whole(10, 100000),
    restSeconds: { ...whole(0, 600), default: 60 },
    note: { type: String, trim: true, maxlength: 120 },
  },
  { toJSON: cleanJson }
);

const daySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 60 },
    exercises: { type: [plannedExerciseSchema], validate: { validator: (l) => l.length >= 1 && l.length <= 20, message: 'Use 1 to 20 exercises per day' } },
  },
  { toJSON: cleanJson }
);

// An official, admin-managed workout plan. Users' own workouts will be a separate collection.
const workoutPlanSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 800 },
    goal: { type: String, enum: WORKOUT_GOALS, required: true },
    difficulty: { type: String, enum: DIFFICULTIES, required: true },
    weeks: { ...whole(1, 52), required: true },
    days: { type: [daySchema], validate: { validator: (l) => l.length >= 1 && l.length <= 7, message: 'Use 1 to 7 training days' } },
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

workoutPlanSchema.index({ status: 1, name: 1 });
workoutPlanSchema.index({ status: 1, difficulty: 1 });
workoutPlanSchema.index({ 'days.exercises.exercise': 1 }); // "is this exercise used in a plan?"

workoutPlanSchema.pre('validate', function () {
  if (!this.slug && this.name) this.slug = slugify(this.name);
});

export default mongoose.model('WorkoutPlan', workoutPlanSchema);
