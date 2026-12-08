import mongoose from 'mongoose';

// One row per user per day that the target changed. The target for any date is the latest row on or before
// that date, so old days keep the target that applied then (history is never rewritten).
// `source` separates values we calculated from values the user typed in.
const nutritionTargetSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    effectiveFrom: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // YYYY-MM-DD
    source: { type: String, enum: ['calculated', 'manual'], required: true },
    calories: { type: Number, required: true, min: 500, max: 10000 },
    proteinG: { type: Number, required: true, min: 0, max: 1000 },
    carbsG: { type: Number, required: true, min: 0, max: 1000 },
    fatG: { type: Number, required: true, min: 0, max: 1000 },
    fiberG: { type: Number, min: 0, max: 200 },
    // Only for calculated targets: how the numbers were produced (shown to the user as "how is this calculated?").
    basis: { type: mongoose.Schema.Types.Mixed },
    inputs: { type: mongoose.Schema.Types.Mixed },
    assumptions: { type: [String], default: undefined },
  },
  { timestamps: true }
);

nutritionTargetSchema.index({ user: 1, effectiveFrom: -1 }, { unique: true });

export default mongoose.model('NutritionTarget', nutritionTargetSchema);
