import mongoose from 'mongoose';

// One row per drink the user logged, always stored in millilitres (screens convert to fl oz if the user prefers).
const hydrationLogSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // the user's calendar day
    amountMl: { type: Number, required: true, min: 10, max: 5000, validate: { validator: Number.isInteger, message: 'amountMl must be a whole number' } },
  },
  { timestamps: true }
);

hydrationLogSchema.index({ date: 1, user: 1 }); // admin analytics: who logged something on or after a date
hydrationLogSchema.index({ user: 1, date: 1, createdAt: 1 });

export default mongoose.model('HydrationLog', hydrationLogSchema);
