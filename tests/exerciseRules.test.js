import { describe, expect, it } from 'vitest';
import { exercises as seedExercises } from '../scripts/data/exercises.js';
import { plans as seedPlans } from '../scripts/data/workoutPlans.js';
import { DIFFICULTIES, EQUIPMENT, EXERCISE_CATEGORIES, MEASUREMENT_TYPES, MUSCLE_GROUPS } from '../config/userOptions.js';
import { describePrescription, prescriptionProblems, rankAlternatives } from '../services/exerciseService.js';
import { slugify } from '../utils/slugify.js';

const ex = (id, name, category, muscleGroups, equipment, difficulty, measurementType = 'reps') => ({ _id: id, name, category, muscleGroups, equipment, difficulty, measurementType });

describe('prescriptionProblems', () => {
  it('requires reps for rep and weight exercises', () => {
    expect(prescriptionProblems('reps', { sets: 3, reps: 10 })).toEqual([]);
    expect(prescriptionProblems('weight_reps', { sets: 3 })).toEqual(['needs reps']);
    expect(prescriptionProblems('reps', { sets: 3, reps: 10, durationSeconds: 30 })).toEqual(['should not have a duration or distance']);
  });

  it('requires a duration for timed exercises and a distance for distance exercises', () => {
    expect(prescriptionProblems('time', { sets: 3, durationSeconds: 30 })).toEqual([]);
    expect(prescriptionProblems('time', { sets: 3, reps: 10 })).toEqual(['needs a duration', 'should not have reps or a distance']);
    expect(prescriptionProblems('distance', { sets: 1, distanceMeters: 2000 })).toEqual([]);
    expect(prescriptionProblems('distance', { sets: 1, distanceMeters: 2000, durationSeconds: 900 })).toEqual([]); // target time is optional
    expect(prescriptionProblems('distance', { sets: 1 })).toEqual(['needs a distance']);
  });
});

describe('describePrescription', () => {
  it('writes each measurement type naturally', () => {
    expect(describePrescription('reps', { sets: 3, reps: 10 })).toBe('3 x 10 reps');
    expect(describePrescription('weight_reps', { sets: 4, reps: 8 })).toBe('4 x 8 reps');
    expect(describePrescription('time', { sets: 3, durationSeconds: 30 })).toBe('3 x 30 s');
    expect(describePrescription('distance', { sets: 1, distanceMeters: 2000, durationSeconds: 900 })).toBe('1 x 2 km (about 15 min)');
    expect(describePrescription('distance', { sets: 1, distanceMeters: 400 })).toBe('1 x 400 m');
  });
});

describe('rankAlternatives', () => {
  const squat = ex('1', 'Bodyweight squat', 'strength', ['quads', 'glutes'], ['none'], 'beginner');
  const goblet = ex('2', 'Goblet squat', 'strength', ['quads', 'glutes', 'core'], ['dumbbell'], 'beginner', 'weight_reps');
  const lunge = ex('3', 'Reverse lunge', 'strength', ['quads', 'glutes', 'hamstrings'], ['none'], 'beginner');
  const curl = ex('4', 'Bicep curl', 'strength', ['biceps'], ['dumbbell'], 'beginner', 'weight_reps');
  const run = ex('5', 'Running', 'cardio', ['quads'], ['none'], 'beginner', 'distance');
  const barbell = ex('6', 'Barbell squat', 'strength', ['quads', 'glutes', 'hamstrings'], ['barbell'], 'advanced', 'weight_reps');

  it('suggests same-category exercises that share a muscle group, never the exercise itself', () => {
    const names = rankAlternatives(squat, [squat, goblet, lunge, curl, run, barbell]).map((e) => e.name);
    expect(names).not.toContain('Bodyweight squat');
    expect(names).not.toContain('Bicep curl'); // no shared muscle group
    expect(names).not.toContain('Running'); // different category
    expect(names).toEqual(expect.arrayContaining(['Goblet squat', 'Reverse lunge', 'Barbell squat']));
  });

  it('ranks closer matches first and respects the limit', () => {
    const names = rankAlternatives(squat, [goblet, lunge, barbell]).map((e) => e.name);
    expect(names[0]).toBe('Reverse lunge'); // same measurement, 2 shared muscles, same difficulty
    expect(rankAlternatives(squat, [goblet, lunge, barbell], 2)).toHaveLength(2);
    expect(rankAlternatives(curl, [squat, run])).toEqual([]); // nothing suitable: an empty list, not filler
  });
});

describe('sample exercise and plan data', () => {
  const bySlug = new Map(seedExercises.map((e) => [slugify(e.name), e]));

  it('exercises use valid values and have instructions', () => {
    for (const e of seedExercises) {
      expect(EXERCISE_CATEGORIES, e.name).toContain(e.category);
      expect(DIFFICULTIES, e.name).toContain(e.difficulty);
      expect(MEASUREMENT_TYPES, e.name).toContain(e.measurementType);
      expect(e.muscleGroups.every((m) => MUSCLE_GROUPS.includes(m)), e.name).toBe(true);
      expect(e.equipment.every((q) => EQUIPMENT.includes(q)), e.name).toBe(true);
      expect(e.instructions.length, e.name).toBeGreaterThan(0);
    }
    expect(bySlug.size).toBe(seedExercises.length);
  });

  it('plans only use library exercises, with fields that match how each is measured', () => {
    for (const plan of seedPlans) {
      for (const [i, day] of plan.days.entries()) {
        for (const entry of day.exercises) {
          const exercise = bySlug.get(entry.exercise);
          expect(exercise, `${plan.name} day ${i + 1}: ${entry.exercise}`).toBeTruthy();
          expect(prescriptionProblems(exercise.measurementType, entry), `${plan.name} day ${i + 1}: ${exercise.name}`).toEqual([]);
        }
      }
    }
  });
});
