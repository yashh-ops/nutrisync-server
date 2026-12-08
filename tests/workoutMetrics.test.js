import { describe, expect, it } from 'vitest';
import { dayTotals, estimateOneRepMax, exerciseHistory, previousPerformance, setProblems, summariseExercise, summariseSession } from '../services/workoutMetrics.js';

const done = (o) => ({ completed: true, ...o });

// Hand calculation: 20x10, 20x8, 25x6 -> volume 200 + 160 + 150 = 510 kg; top weight 25;
// Epley estimates 26.67, 25.33, 30 -> best 30. The unfinished 30 x 5 set counts for nothing.
const press = { _id: 'e1', exercise: 'ex-press', measurementType: 'weight_reps', sets: [done({ weightKg: 20, reps: 10 }), done({ weightKg: 20, reps: 8 }), done({ weightKg: 25, reps: 6 }), { weightKg: 30, reps: 5, completed: false }] };

describe('summariseExercise', () => {
  it('counts only completed sets and matches the hand calculation', () => {
    expect(summariseExercise(press)).toEqual({ setsCompleted: 3, totalReps: 24, volumeKg: 510, topWeightKg: 25, bestEstimatedOneRepMaxKg: 30 });
    expect(Math.round(estimateOneRepMax(20, 10) * 100) / 100).toBe(26.67);
  });

  it('gives no 1RM estimate for high reps or no weight', () => {
    expect(summariseExercise({ measurementType: 'weight_reps', sets: [done({ weightKg: 20, reps: 15 })] })).not.toHaveProperty('bestEstimatedOneRepMaxKg');
    expect(summariseExercise({ measurementType: 'weight_reps', sets: [done({ weightKg: 0, reps: 10 })] })).not.toHaveProperty('bestEstimatedOneRepMaxKg');
  });

  it('handles reps, time and distance exercises with their own measures', () => {
    expect(summariseExercise({ measurementType: 'reps', sets: [done({ reps: 12 }), done({ reps: 10 })] })).toEqual({ setsCompleted: 2, totalReps: 22 });
    expect(summariseExercise({ measurementType: 'time', sets: [done({ durationSeconds: 30 }), done({ durationSeconds: 45 })] })).toEqual({ setsCompleted: 2, totalSeconds: 75 });
    expect(summariseExercise({ measurementType: 'distance', sets: [done({ distanceMeters: 2000, durationSeconds: 900 })] })).toEqual({ setsCompleted: 1, totalMeters: 2000, totalSeconds: 900 });
    expect(summariseExercise({ measurementType: 'distance', sets: [done({ distanceMeters: 5000 })] })).toEqual({ setsCompleted: 1, totalMeters: 5000 });
  });
});

describe('setProblems', () => {
  it('requires the right fields once a set is completed, but allows empty unfinished sets', () => {
    expect(setProblems('reps', { reps: 10, completed: true })).toEqual([]);
    expect(setProblems('reps', { completed: true })).toEqual(['needs reps']);
    expect(setProblems('reps', { completed: false })).toEqual([]);
    expect(setProblems('weight_reps', { reps: 8, completed: true })).toEqual(['needs weight (use 0 for no weight)']);
    expect(setProblems('weight_reps', { reps: 8, weightKg: 0, completed: true })).toEqual([]);
    expect(setProblems('distance', { distanceMeters: 1000, durationSeconds: 300, completed: true })).toEqual([]);
  });

  it('rejects fields that do not fit the exercise', () => {
    expect(setProblems('time', { reps: 5, durationSeconds: 30, completed: true })).toEqual(['does not use reps']);
    expect(setProblems('distance', { weightKg: 5, completed: false })).toEqual(['does not use weightKg']);
  });
});

describe('sessions', () => {
  const make = (id, date, status, exercises, durationSeconds) => ({ _id: id, date, status, exercises, durationSeconds });
  const early = make('s1', '2026-03-02', 'completed', [{ _id: 'a', exercise: 'ex-press', measurementType: 'weight_reps', sets: [done({ weightKg: 20, reps: 10 }), done({ weightKg: 20, reps: 8 })] }], 1800);
  const later = make('s2', '2026-03-09', 'completed', [press], 2400);
  const open = make('s3', '2026-03-10', 'in_progress', [{ _id: 'b', exercise: 'ex-press', measurementType: 'weight_reps', sets: [done({ weightKg: 99, reps: 1 })] }]);

  it('totals a session', () => {
    expect(summariseSession(later)).toEqual({ exercises: [{ entryId: 'e1', exercise: 'ex-press', setsCompleted: 3, totalReps: 24, volumeKg: 510, topWeightKg: 25, bestEstimatedOneRepMaxKg: 30 }], setsCompleted: 3, volumeKg: 510 });
  });

  it('finds the previous performance from completed sessions only, excluding the current one', () => {
    expect(previousPerformance(['ex-press'], [open, later, early], 'new').get('ex-press').date).toBe('2026-03-09');
    expect(previousPerformance(['ex-press'], [later, early], 's2').get('ex-press').date).toBe('2026-03-02');
    expect(previousPerformance(['ex-other'], [later, early], 'x').size).toBe(0);
  });

  it('builds history oldest first with personal bests, ignoring unfinished sessions', () => {
    const result = exerciseHistory('ex-press', [open, later, early]);
    expect(result.history.map((p) => p.date)).toEqual(['2026-03-02', '2026-03-09']);
    expect(result.personalBests).toEqual({ maxWeightKg: 25, bestEstimatedOneRepMaxKg: 30, mostReps: 24 });
    expect(exerciseHistory('ex-none', [early, later])).toEqual({ history: [], personalBests: {} });
  });

  it('totals days that have sessions and leaves other days out', () => {
    expect(dayTotals([open, later, early])).toEqual([
      { date: '2026-03-02', sessions: 1, setsCompleted: 2, volumeKg: 360, durationSeconds: 1800 },
      { date: '2026-03-09', sessions: 1, setsCompleted: 3, volumeKg: 510, durationSeconds: 2400 },
    ]);
    expect(dayTotals([])).toEqual([]);
  });
});
