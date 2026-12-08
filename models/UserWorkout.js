import mongoose from 'mongoose';
import { plannedExerciseSchema } from './WorkoutPlan.js';

// A user's own reusable workout (one session's worth of exercises). Separate from official plans.
const userWorkoutSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    exercises: { type: [plannedExerciseSchema], validate: { validator: (l) => l.length >= 1 && l.length <= 30, message: 'Use 1 to 30 exercises' } },
  },
  { timestamps: true }
);

userWorkoutSchema.index({ user: 1, updatedAt: -1 });
userWorkoutSchema.index({ 'exercises.exercise': 1 }); // "is this exercise in someone's workout?"

export default mongoose.model('UserWorkout', userWorkoutSchema);
