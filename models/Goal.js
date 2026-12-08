import mongoose from 'mongoose';
import { GOAL_TARGET_MAX, GOAL_TYPES, MEASUREMENT_METRICS, METRIC_LIMITS } from '../config/userOptions.js';

// A goal is only a definition. Progress is always CALCULATED from saved records when it is viewed,
// so there are no stored progress numbers that could drift or be faked.
//  nutrition_days / hydration_days / workouts_per_week: `target` = how many days (or workouts) per week
//  measurement_target: reach `target` for `metric`, starting from `startValue` on `startDate`
const goalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: GOAL_TYPES, required: true },
    metric: { type: String, enum: MEASUREMENT_METRICS },
    target: { type: Number, required: true },
    startValue: Number,
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    status: { type: String, enum: ['active', 'archived'], default: 'active' },
  },
  { timestamps: true }
);

goalSchema.index({ user: 1, status: 1 });

goalSchema.pre('validate', function () {
  if (this.type === 'measurement_target') {
    if (!this.metric) this.invalidate('metric', 'Choose what to measure');
    else if (this.startValue === undefined) this.invalidate('startValue', 'A starting value is needed');
    else {
      const [min, max] = METRIC_LIMITS[this.metric];
      if (this.target < min || this.target > max) this.invalidate('target', `Use a value from ${min} to ${max}`);
    }
  } else {
    const max = GOAL_TARGET_MAX[this.type];
    if (!Number.isInteger(this.target) || this.target < 1 || this.target > max) this.invalidate('target', `Use a whole number from 1 to ${max}`);
    if (this.metric) this.invalidate('metric', 'This kind of goal has no metric');
  }
});

export default mongoose.model('Goal', goalSchema);
