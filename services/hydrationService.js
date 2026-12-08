// Pure hydration rules (no database), so they are easy to test.

export const DEFAULT_TARGET_ML = 2000; // the built-in default; admins can change it in platform settings
export const MAX_ENTRIES_PER_DAY = 100;
export const MAX_DAY_TOTAL_ML = 20000; // sanity limit against typos, not a health rule
export const MAX_TARGET_HISTORY = 366;

// The target that applied on a date: the latest entry on or before it, else the default.
export function targetOn(targets = [], dateKey, defaultMl = DEFAULT_TARGET_ML) {
  const applicable = targets.filter((t) => t.effectiveFrom <= dateKey).sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));
  if (applicable.length === 0) return { ml: defaultMl, effectiveFrom: null, isDefault: true };
  return { ml: applicable[0].ml, effectiveFrom: applicable[0].effectiveFrom, isDefault: false };
}

// Returns a NEW sorted list with the target for `dateKey` set (replacing one for the same day).
// Old days keep the target that applied then. The oldest entries are dropped past the limit.
export function withTarget(targets = [], dateKey, ml) {
  const plain = targets.map((t) => ({ effectiveFrom: t.effectiveFrom, ml: t.ml }));
  const next = [...plain.filter((t) => t.effectiveFrom !== dateKey), { effectiveFrom: dateKey, ml }];
  next.sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? -1 : 1));
  return next.slice(-MAX_TARGET_HISTORY);
}

// remaining = target - drunk (negative once above the target); percent = round(drunk / target x 100), not capped.
export function describeProgress(totalMl, targetMl) {
  return { remainingMl: targetMl - totalMl, percent: targetMl > 0 ? Math.round((totalMl / targetMl) * 100) : null };
}

export const toEntryResponse = (entry) => ({
  id: String(entry._id),
  date: entry.date,
  amountMl: entry.amountMl,
  loggedAt: entry.createdAt,
});
