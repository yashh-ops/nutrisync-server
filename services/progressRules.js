// Pure progress rules (no database). Documented in docs/PROGRESS_RULES.md.
// Principles: weeks run Monday to Sunday; only saved records count; a day or week without data is simply
// "no data" (never a zero that was not logged, never a failure); the current, unfinished week never breaks a streak.
import { addDaysKey } from '../utils/dateKeys.js';

const round1 = (n) => Math.round(n * 10) / 10;

export const weekStart = (dateKey) => {
  const dow = (new Date(`${dateKey}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return addDaysKey(dateKey, -dow);
};
export const dayOfWeekIndex = (dateKey) => (new Date(`${dateKey}T00:00:00Z`).getUTCDay() + 6) % 7;
export const weekRange = (dateKey) => ({ from: weekStart(dateKey), to: addDaysKey(weekStart(dateKey), 6) });

export function monthRange(dateKey) {
  const [year, month] = dateKey.split('-').map(Number);
  return { from: `${year}-${String(month).padStart(2, '0')}-01`, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
}

export function datesBetween(from, to) {
  const dates = [];
  for (let d = from; d <= to; d = addDaysKey(d, 1)) dates.push(d);
  return dates;
}

// Monday of each of the last `count` weeks, oldest first; the last one is the week containing `todayKey`.
export const recentWeekStarts = (todayKey, count) =>
  Array.from({ length: count }, (_, i) => addDaysKey(weekStart(todayKey), -7 * (count - 1 - i)));

// Latest target that applied on `dateKey` (rows have effectiveFrom), or undefined.
export function targetOn(rows, dateKey) {
  return rows.filter((r) => r.effectiveFrom <= dateKey).sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1))[0];
}

// daily = { mealDays: Map(date -> {calories, proteinG}), waterDays: Map(date -> ml), workoutDays: Map(date -> {sessions, ...}) }
// Counts per week: days with a food entry, days the water target was met, completed workouts.
export function weeklyMetrics(weekStarts, daily, waterTargetOn) {
  return weekStarts.map((start) => {
    const dates = datesBetween(start, addDaysKey(start, 6));
    return {
      start,
      nutritionDays: dates.filter((d) => daily.mealDays.has(d)).length,
      hydrationDays: dates.filter((d) => daily.waterDays.has(d) && daily.waterDays.get(d) >= waterTargetOn(d)).length,
      workouts: dates.reduce((n, d) => n + (daily.workoutDays.get(d)?.sessions ?? 0), 0),
    };
  });
}

// flags: one boolean per COMPLETED week, oldest first. currentMet: the unfinished week already reached the target.
// current = weeks in a row up to now (an unfinished week that has not reached the target yet does NOT break it)
export function streaks(flags, currentMet = false) {
  let best = 0;
  let run = 0;
  for (const met of flags) {
    run = met ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const current = run + (currentMet ? 1 : 0);
  return { current, best: Math.max(best, current) };
}

const METRIC_KEY = { nutrition_days: 'nutritionDays', hydration_days: 'hydrationDays', workouts_per_week: 'workouts' };

// weeks: output of weeklyMetrics for the recent weeks (oldest first, last = current week).
// Weeks before the goal was created are ignored. Returns this week's count and the finished weeks.
export function evaluateRateGoal(goal, weeks, todayKey) {
  const key = METRIC_KEY[goal.type];
  const goalWeek = weekStart(goal.startDate);
  const relevant = weeks.filter((w) => w.start >= goalWeek);
  const currentWeek = weeks.at(-1);
  const completed = relevant.filter((w) => w.start !== currentWeek.start).map((w) => ({ weekStart: w.start, count: w[key], met: w[key] >= goal.target }));
  const current = { count: currentWeek[key], target: goal.target, met: currentWeek[key] >= goal.target, daysLeft: 6 - dayOfWeekIndex(todayKey) };
  const weeksMet = completed.filter((w) => w.met).length;
  return { current, completedWeeks: completed, weeksMet, weeksTracked: completed.length, streak: streaks(completed.map((w) => w.met), current.met) };
}

// How far along a measurement goal is. Moving the wrong way shows 0% (and a negative-direction change), not an error.
export function measurementProgress({ startValue, targetValue, currentValue }) {
  const total = targetValue - startValue;
  const reached = total === 0 ? true : total > 0 ? currentValue >= targetValue : currentValue <= targetValue;
  const percent = total === 0 ? 100 : Math.max(0, Math.min(100, Math.round(((currentValue - startValue) / total) * 100)));
  return { percent, change: round1(currentValue - startValue), remaining: round1(targetValue - currentValue), reached, direction: total > 0 ? 'increase' : total < 0 ? 'decrease' : 'maintain' };
}

// A week or month overview. Averages use only days that have data. `days` covers every date in the period with
// null where nothing was logged, so charts show gaps instead of invented zeros.
export function buildOverview({ from, to, todayKey, daily, nutritionTargets, waterTargetOn, measurements }) {
  const dates = datesBetween(from, to);
  const days = dates.map((date) => {
    const meal = daily.mealDays.get(date);
    const water = daily.waterDays.get(date);
    const training = daily.workoutDays.get(date);
    return {
      date,
      calories: meal ? meal.calories : null,
      proteinG: meal ? meal.proteinG : null,
      targetCalories: targetOn(nutritionTargets, date)?.calories ?? null,
      waterMl: water ?? null,
      targetWaterMl: waterTargetOn(date),
      workouts: training ? training.sessions : null,
    };
  });

  const eaten = days.filter((d) => d.calories !== null);
  const watered = days.filter((d) => d.waterMl !== null);
  const trained = days.filter((d) => d.workouts !== null);
  const mean = (list, key, digits) => (list.length ? (digits ? round1 : Math.round)(list.reduce((s, d) => s + d[key], 0) / list.length) : null);

  const byMetric = new Map();
  for (const m of [...measurements].sort((a, b) => (a.date < b.date ? -1 : 1))) {
    if (m.date < from || m.date > to) continue;
    byMetric.set(m.metric, [...(byMetric.get(m.metric) ?? []), m]);
  }

  return {
    from, to,
    daysInPeriod: dates.length,
    daysElapsed: dates.filter((d) => d <= todayKey).length,
    days,
    nutrition: { daysLogged: eaten.length, avgCalories: mean(eaten, 'calories'), avgProteinG: mean(eaten, 'proteinG', true), targetCalories: targetOn(nutritionTargets, to < todayKey ? to : todayKey)?.calories ?? null },
    hydration: { daysLogged: watered.length, daysTargetMet: watered.filter((d) => d.waterMl >= d.targetWaterMl).length, avgMl: mean(watered, 'waterMl') },
    workouts: {
      sessions: trained.reduce((n, d) => n + d.workouts, 0),
      daysTrained: trained.length,
      sets: [...daily.workoutDays.entries()].filter(([d]) => d >= from && d <= to).reduce((n, [, v]) => n + v.setsCompleted, 0),
      volumeKg: round1([...daily.workoutDays.entries()].filter(([d]) => d >= from && d <= to).reduce((n, [, v]) => n + v.volumeKg, 0)),
      durationSeconds: [...daily.workoutDays.entries()].filter(([d]) => d >= from && d <= to).reduce((n, [, v]) => n + v.durationSeconds, 0),
    },
    measurements: [...byMetric.entries()].map(([metric, points]) => ({
      metric,
      first: { date: points[0].date, value: points[0].value },
      last: { date: points.at(-1).date, value: points.at(-1).value },
      change: points.length > 1 ? round1(points.at(-1).value - points[0].value) : null,
    })),
  };
}
