import mongoose from 'mongoose';
import { MEASUREMENT_METRICS, METRIC_LIMITS } from '../config/userOptions.js';

// An optional body measurement on a day. One value per metric per day (logging again replaces it).
const progressMeasurementSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    metric: { type: String, enum: MEASUREMENT_METRICS, required: true },
    value: { type: Number, required: true },
  },
  { timestamps: true }
);

progressMeasurementSchema.index({ date: 1, user: 1 }); // admin analytics: who logged something on or after a date
progressMeasurementSchema.index({ user: 1, metric: 1, date: 1 }, { unique: true });

progressMeasurementSchema.pre('validate', function () {
  const limits = METRIC_LIMITS[this.metric];
  if (limits && (this.value < limits[0] || this.value > limits[1])) {
    this.invalidate('value', `Use a value from ${limits[0]} to ${limits[1]}`);
  }
});

export default mongoose.model('ProgressMeasurement', progressMeasurementSchema);
