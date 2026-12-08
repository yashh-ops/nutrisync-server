import { describe, expect, it } from 'vitest';
import { buildOverview, datesBetween, evaluateRateGoal, measurementProgress, monthRange, recentWeekStarts, streaks, targetOn, weekRange, weekStart, weeklyMetrics } from '../services/progressRules.js';

const eq = (actual, expected) => expect(actual).toEqual(expected);

describe('weeks and dates', () => {
  it('weeks run Monday to Sunday', () => {
    expect(weekStart('2026-03-09')).toBe('2026-03-09');
    expect(weekStart('2026-03-15')).toBe('2026-03-09');
    expect(weekStart('2026-03-16')).toBe('2026-03-16');
    expect(weekStart('2026-03-01')).toBe('2026-02-23');
    eq(weekRange('2026-03-12'), { from: '2026-03-09', to: '2026-03-15' });
  });
  it('knows month lengths including leap years', () => {
    eq(monthRange('2026-02-10'), { from: '2026-02-01', to: '2026-02-28' });
    eq(monthRange('2028-02-10'), { from: '2028-02-01', to: '2028-02-29' });
    eq(monthRange('2026-12-31'), { from: '2026-12-01', to: '2026-12-31' });
    expect(datesBetween('2026-03-30', '2026-04-02').join()).toBe('2026-03-30,2026-03-31,2026-04-01,2026-04-02');
    eq(recentWeekStarts('2026-03-12', 3), ['2026-02-23', '2026-03-02', '2026-03-09']);
  });
});

describe('streaks', () => {
  it('never lets the unfinished week break a streak', () => {
    eq(streaks([true, true, false, true, true], false), { current: 2, best: 2 });
    eq(streaks([true, true, true], false), { current: 3, best: 3 });
    eq(streaks([true, true, true], true), { current: 4, best: 4 });
    eq(streaks([true, false], false), { current: 0, best: 1 }); // the best is kept
    eq(streaks([], true), { current: 1, best: 1 });
    eq(streaks([], false), { current: 0, best: 0 });
  });
});

describe('measurementProgress', () => {
  it('handles losing, gaining, overshooting and moving the wrong way', () => {
    eq(measurementProgress({ startValue: 80, targetValue: 70, currentValue: 76 }), { percent: 40, change: -4, remaining: -6, reached: false, direction: 'decrease' });
    const overshoot = measurementProgress({ startValue: 80, targetValue: 70, currentValue: 69 });
    expect([overshoot.reached, overshoot.percent]).toEqual([true, 100]);
    expect(measurementProgress({ startValue: 80, targetValue: 70, currentValue: 83 }).percent).toBe(0); // never negative
    eq(measurementProgress({ startValue: 60, targetValue: 65, currentValue: 62.5 }), { percent: 50, change: 2.5, remaining: 2.5, reached: false, direction: 'increase' });
    expect(measurementProgress({ startValue: 70, targetValue: 70, currentValue: 70 }).percent).toBe(100);
  });
});

describe('weekly goals', () => {
  // Today is Wednesday 2026-03-18; the current week started Monday 2026-03-16.
  const mealDays = new Map(['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-16', '2026-03-17'].map((d) => [d, { calories: 2000, proteinG: 100 }]));
  const waterDays = new Map([['2026-03-09', 2200], ['2026-03-10', 1500], ['2026-03-16', 2100]]);
  const workoutDays = new Map([['2026-03-03', { sessions: 1 }], ['2026-03-10', { sessions: 1 }], ['2026-03-12', { sessions: 1 }], ['2026-03-17', { sessions: 1 }]]);
  const weeks = weeklyMetrics(recentWeekStarts('2026-03-18', 3), { mealDays, waterDays, workoutDays }, () => 2000);

  it('counts logged days, water-target days and workouts per week', () => {
    eq(weeks, [
      { start: '2026-03-02', nutritionDays: 3, hydrationDays: 0, workouts: 1 },
      { start: '2026-03-09', nutritionDays: 4, hydrationDays: 1, workouts: 2 },
      { start: '2026-03-16', nutritionDays: 2, hydrationDays: 1, workouts: 1 },
    ]);
  });

  it('reports this week so far without calling it a miss, and builds the streak from finished weeks', () => {
    const g = evaluateRateGoal({ type: 'nutrition_days', target: 3, startDate: '2026-02-01' }, weeks, '2026-03-18');
    eq(g.current, { count: 2, target: 3, met: false, daysLeft: 4 });
    eq(g.completedWeeks.map((w) => w.met), [true, true]);
    eq(g.streak, { current: 2, best: 2 });
    expect(g.weeksMet).toBe(2);
  });

  it('ignores weeks from before the goal existed', () => {
    const late = evaluateRateGoal({ type: 'workouts_per_week', target: 2, startDate: '2026-03-10' }, weeks, '2026-03-18');
    eq(late.completedWeeks.map((w) => [w.weekStart, w.met]), [['2026-03-09', true]]);
    expect(evaluateRateGoal({ type: 'hydration_days', target: 1, startDate: '2026-03-01' }, weeks, '2026-03-18').current.met).toBe(true);
  });
});

describe('buildOverview', () => {
  const empty = { mealDays: new Map(), waterDays: new Map(), workoutDays: new Map() };

  it('keeps days without records as null and averages only logged days', () => {
    const ov = buildOverview({
      from: '2026-03-16', to: '2026-03-22', todayKey: '2026-03-18',
      daily: {
        mealDays: new Map([['2026-03-16', { calories: 2000, proteinG: 100 }], ['2026-03-17', { calories: 1800, proteinG: 90 }]]),
        waterDays: new Map([['2026-03-16', 2100]]),
        workoutDays: new Map([['2026-03-17', { sessions: 1, setsCompleted: 12, volumeKg: 500, durationSeconds: 2400 }]]),
      },
      nutritionTargets: [{ effectiveFrom: '2026-01-01', calories: 1900 }], waterTargetOn: () => 2000,
      measurements: [{ date: '2026-03-16', metric: 'weight', value: 70 }, { date: '2026-03-20', metric: 'weight', value: 69.4 }, { date: '2026-03-01', metric: 'weight', value: 72 }, { date: '2026-03-17', metric: 'waist', value: 80 }],
    });
    expect([ov.daysInPeriod, ov.daysElapsed]).toEqual([7, 3]);
    expect([ov.days[2].calories, ov.days[2].waterMl, ov.days[2].workouts]).toEqual([null, null, null]);
    eq(ov.nutrition, { daysLogged: 2, avgCalories: 1900, avgProteinG: 95, targetCalories: 1900 });
    eq(ov.hydration, { daysLogged: 1, daysTargetMet: 1, avgMl: 2100 });
    eq(ov.workouts, { sessions: 1, daysTrained: 1, sets: 12, volumeKg: 500, durationSeconds: 2400 });
    eq(ov.measurements, [
      { metric: 'weight', first: { date: '2026-03-16', value: 70 }, last: { date: '2026-03-20', value: 69.4 }, change: -0.6 }, // the 1 March value is outside the period
      { metric: 'waist', first: { date: '2026-03-17', value: 80 }, last: { date: '2026-03-17', value: 80 }, change: null },
    ]);
  });

  it('gives null (not 0) when nothing was logged', () => {
    const ov = buildOverview({ from: '2026-03-02', to: '2026-03-08', todayKey: '2026-03-18', daily: empty, nutritionTargets: [], waterTargetOn: () => 2000, measurements: [] });
    expect([ov.nutrition.avgCalories, ov.hydration.avgMl, ov.nutrition.targetCalories]).toEqual([null, null, null]);
  });

  it('picks the target that applied on a date', () => {
    expect(targetOn([{ effectiveFrom: '2026-02-01', calories: 1800 }, { effectiveFrom: '2026-03-01', calories: 2000 }], '2026-02-20').calories).toBe(1800);
  });
});
