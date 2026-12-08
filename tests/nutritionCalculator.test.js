import { describe, expect, it } from 'vitest';
import { ageOn, calculateTargets } from '../services/nutritionCalculator.js';

const dob = (text) => new Date(`${text}T00:00:00.000Z`);

// Hand-calculated reference: female, 30, 165 cm, 60 kg, light activity, weight loss.
// BMR = 10*60 + 6.25*165 - 5*30 - 161 = 1320.25; TDEE = 1320.25 * 1.375 = 1815.3
// Calories = TDEE * 0.85 = 1543. Protein 1.6 g/kg = 96 g. Fat 25% = 43 g. Carbs fill the rest = 193 g. Fibre 14 g/1000 kcal = 22 g.
const reference = {
  dateOfBirth: dob('1996-03-10'),
  sex: 'female',
  heightCm: 165,
  weightKg: 60,
  activityLevel: 'light',
  fitnessGoal: 'weight_management',
};

describe('ageOn', () => {
  it('counts whole years and respects the birthday', () => {
    expect(ageOn(dob('1996-03-10'), '2026-03-09')).toBe(29);
    expect(ageOn(dob('1996-03-10'), '2026-03-10')).toBe(30);
  });
});

describe('calculateTargets', () => {
  it('matches the hand-calculated reference', () => {
    const result = calculateTargets(reference, '2026-03-10');
    expect(result.ok).toBe(true);
    expect(result.basis).toMatchObject({ bmr: 1320, tdee: 1815, adjustmentPercent: -15, floorApplied: false });
    expect(result.targets).toEqual({ calories: 1543, proteinG: 96, carbsG: 193, fatG: 43, fiberG: 22 });
  });

  it('uses no adjustment for maintenance and +10% for muscle building', () => {
    const male = { dateOfBirth: dob('1990-01-01'), sex: 'male', heightCm: 180, weightKg: 80, activityLevel: 'moderate' };
    // BMR = 800 + 1125 - 180 + 5 = 1750; TDEE = 1750 * 1.55 = 2712.5
    const maintain = calculateTargets({ ...male, fitnessGoal: 'maintenance' }, '2026-06-01');
    expect(maintain.targets.calories).toBe(2713);
    const build = calculateTargets({ ...male, fitnessGoal: 'muscle_building' }, '2026-06-01');
    expect(build.targets.calories).toBe(Math.round(2712.5 * 1.1));
    expect(build.targets.proteinG).toBe(144); // 1.8 g/kg * 80 kg
  });

  it('adds calories when the weight goal is to gain', () => {
    const gain = calculateTargets({ ...reference, weightDirection: 'gain' }, '2026-03-10');
    expect(gain.basis.adjustmentPercent).toBe(10);
    expect(gain.targets.calories).toBeGreaterThan(calculateTargets(reference, '2026-03-10').targets.calories);
  });

  it('never goes below the conservative minimum and says so', () => {
    const small = { dateOfBirth: dob('2005-01-01'), sex: 'female', heightCm: 150, weightKg: 45, activityLevel: 'sedentary', fitnessGoal: 'weight_management' };
    const result = calculateTargets(small, '2026-06-01');
    expect(result.targets.calories).toBe(1200);
    expect(result.basis.floorApplied).toBe(true);
    expect(result.assumptions.join(' ')).toMatch(/minimum/);
  });

  it('works without sex and explains the assumption', () => {
    const { sex, ...noSex } = reference;
    const result = calculateTargets(noSex, '2026-03-10');
    expect(result.ok).toBe(true);
    expect(result.inputs.sex).toBe('unspecified');
    expect(result.assumptions.join(' ')).toMatch(/midpoint/);
  });

  it('lists exactly which required fields are missing', () => {
    expect(calculateTargets({ heightCm: 170 }, '2026-06-01')).toEqual({
      ok: false,
      reason: 'MISSING_FIELDS',
      missing: ['dateOfBirth', 'weightKg', 'activityLevel', 'fitnessGoal'],
    });
  });

  it('does not calculate for under-18s', () => {
    const result = calculateTargets({ ...reference, dateOfBirth: dob('2015-01-01') }, '2026-06-01');
    expect(result).toMatchObject({ ok: false, reason: 'UNDER_18' });
  });

  it('keeps carbohydrates at zero or above', () => {
    const heavyProtein = { ...reference, weightKg: 500, fitnessGoal: 'muscle_building', activityLevel: 'sedentary', heightCm: 50 };
    expect(calculateTargets(heavyProtein, '2026-03-10').targets.carbsG).toBeGreaterThanOrEqual(0);
  });
});
