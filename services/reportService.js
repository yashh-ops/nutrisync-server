import AppError from '../utils/AppError.js';
import { addDaysKey, diffDaysKey } from '../utils/dateKeys.js';

export const MAX_RANGE_DAYS = 92;
export const MIN_GROUP_SIZE = 3; // lists of "top" items hide anything used by fewer people than this

// from/to default to the last 30 days ending today. Range limits keep every report query bounded.
export function resolveRange({ from, to } = {}, today) {
  const end = to ?? today;
  const start = from ?? addDaysKey(end, -29);
  if (start > end) throw new AppError(422, '"from" must not be after "to".', 'INVALID_RANGE');
  if (diffDaysKey(end, start) + 1 > MAX_RANGE_DAYS) throw new AppError(422, `Choose a range of at most ${MAX_RANGE_DAYS} days.`, 'INVALID_RANGE');
  return { from: start, to: end };
}

// Reports never list items used by only one or two people (small groups could point at an individual).
export const hideSmallGroups = (items, key = 'users', min = MIN_GROUP_SIZE) => items.filter((item) => item[key] >= min);

// One row per day in the range. `rows` = [{ _id: 'YYYY-MM-DD', ...numbers }]; days without events get 0 for each key.
// (These count platform events such as registrations, so a zero is a real zero.)
export function fillSeries(rows, from, to, keys) {
  const byDate = new Map(rows.map((r) => [r._id, r]));
  const out = [];
  for (let date = from; date <= to; date = addDaysKey(date, 1)) {
    const row = byDate.get(date);
    out.push({ date, ...Object.fromEntries(keys.map((k) => [k, row?.[k] ?? 0])) });
  }
  return out;
}

// CSV that is safe to open in a spreadsheet: text that starts with = + - @ (or a tab/CR) could run as a formula,
// so it is prefixed with an apostrophe; quotes, commas and newlines are escaped.
const FORMULA_START = /^[=+\-@\t\r]/;
function cell(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && FORMULA_START.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
export function toCsv(columns, rows) {
  const lines = [columns.map((c) => cell(c.label)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(row[c.key])).join(','));
  return `${lines.join('\r\n')}\r\n`;
}
