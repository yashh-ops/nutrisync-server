import mongoose from 'mongoose';
import { MEASUREMENT_TYPES } from '../config/userOptions.js';

const cleanJson = {
  transform(doc, ret) {
    ret.id = ret._id;
    delete ret._id;
    delete ret.__v;
    return ret;
  },
};

// One logged set. Which fields are used depends on the exercise's measurement type (see services/workoutMetrics.js).
// Weight is always kilograms and distance metres; screens convert for display.
const setSchema = new mongoose.Schema(
  {
    reps: { type: Number, min: 1, max: 1000, validate: { validator: Number.isInteger, message: 'Use a whole number' } },
    weightKg: { type: Number, min: 0, max: 1000 },
    durationSeconds: { type: Number, min: 1, max: 86400, validate: { validator: Number.isInteger, message: 'Use whole seconds' } },
    distanceMeters: { type: Number, min: 1, max: 1000000 },
    completed: { type: Boolean, default: false }, // only completed sets count towards totals
  },
  { toJSON: cleanJson }
);

const sessionExerciseSchema = new mongoose.Schema(
  {
    exercise: { type: mongoose.Schema.Types.ObjectId, ref: 'Exercise', required: true },
    // Snapshots, so history stays readable even if the exercise is later renamed.
    exerciseName: { type: String, required: true },
    measurementType: { type: String, enum: MEASUREMENT_TYPES, required: true },
    restSeconds: { type: Number, min: 0, max: 600, default: 60 },
    target: { sets: Number, reps: Number, durationSeconds: Number, distanceMeters: Number }, // what the plan asked for, if any
    sets: { type: [setSchema], validate: { validator: (l) => l.length <= 20, message: 'Use at most 20 sets' } },
  },
  { toJSON: cleanJson }
);

const workoutSessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // the user's calendar day
    name: { type: String, required: true, trim: true, maxlength: 120 },
    sourceType: { type: String, enum: ['plan', 'custom', 'freeform'], required: true },
    sourceId: mongoose.Schema.Types.ObjectId,
    status: { type: String, enum: ['in_progress', 'completed'], default: 'in_progress' },
    startedAt: { type: Date, default: Date.now },
    completedAt: Date,
    durationSeconds: Number,
    notes: { type: String, trim: true, maxlength: 500 },
    exercises: { type: [sessionExerciseSchema], validate: { validator: (l) => l.length <= 30, message: 'Use at most 30 exercises' } },
  },
  { timestamps: true, toJSON: cleanJson }
);

workoutSessionSchema.index({ date: 1, user: 1 }); // admin analytics: who logged something on or after a date
workoutSessionSchema.index({ user: 1, date: -1 });
workoutSessionSchema.index({ user: 1, status: 1 });
workoutSessionSchema.index({ user: 1, completedAt: -1 });
workoutSessionSchema.index({ 'exercises.exercise': 1 });

export default mongoose.model('WorkoutSession', workoutSessionSchema);
