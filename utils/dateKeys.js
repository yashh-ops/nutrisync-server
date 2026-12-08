// Calendar-day helpers for "YYYY-MM-DD" strings. UTC arithmetic keeps results identical on every server.
export function addDaysKey(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const diffDaysKey = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

// The seven dates of a plan that starts on `startDate`.
export const planDates = (startDate) => Array.from({ length: 7 }, (_, i) => addDaysKey(startDate, i));
