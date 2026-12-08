import { z } from 'zod';
import { paginationQuery } from './common.js';
import { dateKey } from './profileValidators.js';

export const targetDateQuery = z.object({ date: dateKey.optional() }).strict();
export const targetHistoryQuery = z.object({ ...paginationQuery }).strict();

// Manual targets are the user's own choice, so only sanity limits apply.
export const manualTargetBody = z
  .object({
    calories: z.number().int().min(800).max(10000),
    proteinG: z.number().int().min(0).max(1000),
    carbsG: z.number().int().min(0).max(1000),
    fatG: z.number().int().min(0).max(1000),
    fiberG: z.number().int().min(0).max(200).optional(),
    today: dateKey.optional(),
  })
  .strict();

export const recalculateBody = z.object({ today: dateKey.optional() }).strict();
