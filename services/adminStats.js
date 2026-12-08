import { addDaysKey } from '../utils/dateKeys.js';

// Pure helpers for admin metrics.

// `rows` = [{ _id: 'YYYY-MM-DD', count }] for the days that had events. Returns one entry per day from..to with
// 0 for days that had none. (These are counts of platform events such as registrations, not users' own logged data,
// so a zero here is a real zero.)
export function fillDailyCounts(rows, from, to) {
  const byDate = new Map(rows.map((r) => [r._id, r.count]));
  const days = [];
  for (let date = from; date <= to; date = addDaysKey(date, 1)) days.push({ date, count: byDate.get(date) ?? 0 });
  return days;
}

// Combines several lists of user ids into the number of DIFFERENT users (a user who logged food and water counts once).
export const countDistinctUsers = (...lists) => new Set(lists.flat().map(String)).size;

// Active user = someone with at least one saved food, water, workout or measurement record dated in the window.
// (Signing in alone does not count, and nothing about HOW MUCH they logged is considered.)
export const ACTIVE_USER_DEFINITION =
  'A user with at least one saved food, water, workout or body-measurement record dated within the period.';
