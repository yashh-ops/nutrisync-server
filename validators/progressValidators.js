import { z } from 'zod';
import { GOAL_TARGET_MAX, MEASUREMENT_METRICS, METRIC_LIMITS } from '../config/userOptions.js';
import { objectId } from './common.js';
import { dateKey } from './profileValidators.js';

const metric = z.enum(MEASUREMENT_METRICS);
const withinLimits = (v, ctx) => {
  const [min, max] = METRIC_LIMITS[v.metric];
  if (v.value !== undefined && (v.value < min || v.value > max)) ctx.addIssue({ code: 'custom', path: ['value'], message: `Use a value from ${min} to ${max}` });
  if (v.target !== undefined && v.metric && (v.target < min || v.target > max)) ctx.addIssue({ code: 'custom', path: ['target'], message: `Use a value from ${min} to ${max}` });
};

export const measurementBody = z.object({ date: dateKey, metric, value: z.number() }).strict().superRefine(withinLimits);
export const measurementsQuery = z.object({ metric: metric.optional(), from: dateKey.optional(), to: dateKey.optional() }).strict();
export const measurementParams = z.object({ id: objectId }).strict();
export const overviewQuery = z.object({ period: z.enum(['week', 'month']).default('week'), date: dateKey.optional(), today: dateKey.optional() }).strict();

// ---------- goals ----------
const rateGoal = (type) =>
  z.object({ type: z.literal(type), target: z.number().int('Use a whole number').min(1).max(GOAL_TARGET_MAX[type]), today: dateKey.optional() }).strict();

export const createGoalBody = z.discriminatedUnion('type', [
  rateGoal('nutrition_days'),
  rateGoal('hydration_days'),
  rateGoal('workouts_per_week'),
  z.object({ type: z.literal('measurement_target'), metric, target: z.number(), today: dateKey.optional() }).strict(),
  // The range check is applied to the whole union: zod's discriminatedUnion only accepts plain object options.
]).superRefine((goal, ctx) => {
  if (goal.type === 'measurement_target') withinLimits(goal, ctx);
});

export const updateGoalBody = z
  .object({ target: z.number().optional(), status: z.enum(['active', 'archived']).optional() })
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Provide at least one field to update');

export const listGoalsQuery = z.object({ status: z.enum(['active', 'archived']).default('active'), today: dateKey.optional() }).strict();
