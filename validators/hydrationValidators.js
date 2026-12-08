import { z } from 'zod';
import { dateKey } from './profileValidators.js';

const amountMl = z.number().int('Use a whole number of millilitres').min(10, 'Use at least 10 ml').max(5000, 'Use at most 5000 ml');

export const addHydrationBody = z.object({ date: dateKey, amountMl }).strict();
export const updateHydrationBody = z.object({ amountMl }).strict();
export const targetBody = z
  .object({
    ml: z.number().int('Use a whole number of millilitres').min(500, 'Use at least 500 ml').max(10000, 'Use at most 10000 ml'),
    today: dateKey.optional(), // the user's local date, see resolveToday
  })
  .strict();
