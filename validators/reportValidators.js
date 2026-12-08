import { z } from 'zod';
import { dateKey } from './profileValidators.js';

export const REPORT_NAMES = ['user-activity', 'nutrition', 'workouts', 'goals', 'content', 'operations'];

export const reportParams = z.object({ report: z.enum(REPORT_NAMES) }).strict();
export const reportQuery = z.object({ from: dateKey.optional(), to: dateKey.optional() }).strict();
export const exportQuery = z.object({ from: dateKey.optional(), to: dateKey.optional(), table: z.string().regex(/^[a-z-]{1,30}$/).optional() }).strict();
