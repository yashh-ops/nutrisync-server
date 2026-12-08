// Rule-based calorie and macro estimates. Pure functions: no database, no randomness, no AI.
// Every rule is written out in docs/NUTRITION_RULES.md. These are general estimates, not medical advice.

export const DISCLAIMER =
  'These numbers are estimates for general guidance. They are not medical advice and do not diagnose or treat any condition. ' +
  'Talk to a doctor or registered dietitian before making major changes to how you eat.';

export const ACTIVITY_FACTORS = {
  sedentary: 1.2, // little or no exercise
  light: 1.375, // light exercise 1-3 days a week
  moderate: 1.55, // moderate exercise 3-5 days a week
  active: 1.725, // hard exercise 6-7 days a week
  very_active: 1.9, // very hard exercise or a physical job
};

// Mifflin-St Jeor sex constant. "unspecified" uses the midpoint of the two.
const SEX_CONSTANT = { male: 5, female: -161, unspecified: -78 };

// Conservative lower limits so a goal never produces a very-low-calorie target.
const CALORIE_FLOOR = { male: 1500, female: 1200, unspecified: 1350 };

// Protein in grams per kilogram of body weight.
const PROTEIN_PER_KG = {
  general_nutrition: 1.0,
  maintenance: 1.2,
  weight_loss: 1.6,
  weight_gain: 1.4,
  muscle_building: 1.8,
};

const FAT_SHARE = 0.25; // of total calories
const FIBER_PER_1000_KCAL = 14;
const REQUIRED_FIELDS = ['dateOfBirth', 'heightCm', 'weightKg', 'activityLevel', 'fitnessGoal'];

// Whole years of age on a given day ("YYYY-MM-DD"). dateOfBirth is stored as a UTC date.
export function ageOn(dateOfBirth, dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const dob = new Date(dateOfBirth);
  let age = year - dob.getUTCFullYear();
  const monthDiff = month - 1 - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && day < dob.getUTCDate())) age -= 1;
  return age;
}

function goalAdjustment(goal, direction) {
  if (goal === 'weight_management') return direction === 'gain' ? 10 : -15;
  if (goal === 'muscle_building') return 10;
  return 0; // general_nutrition and maintenance
}

function proteinKey(goal, direction) {
  if (goal === 'weight_management') return direction === 'gain' ? 'weight_gain' : 'weight_loss';
  return goal;
}

// profile: plain object with the user's profile fields. dateKey: the day the target applies to.
// Returns { ok: true, targets, basis, inputs, assumptions } or { ok: false, reason, ... }.
export function calculateTargets(profile = {}, dateKey) {
  const missing = REQUIRED_FIELDS.filter((field) => profile[field] === undefined || profile[field] === null);
  if (missing.length > 0) return { ok: false, reason: 'MISSING_FIELDS', missing };

  const ageYears = ageOn(profile.dateOfBirth, dateKey);
  if (ageYears < 18) {
    return {
      ok: false,
      reason: 'UNDER_18',
      message: 'Automatic targets are only calculated for adults. A doctor or dietitian can advise on needs for under-18s.',
    };
  }

  const { heightCm, weightKg, activityLevel, fitnessGoal } = profile;
  const sex = profile.sex ?? 'unspecified';
  const direction = fitnessGoal === 'weight_management' ? profile.weightDirection ?? 'lose' : null;

  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + SEX_CONSTANT[sex];
  const activityFactor = ACTIVITY_FACTORS[activityLevel];
  const tdee = bmr * activityFactor;

  const adjustmentPercent = goalAdjustment(fitnessGoal, direction);
  let calories = tdee * (1 + adjustmentPercent / 100);
  const floor = CALORIE_FLOOR[sex];
  const floorApplied = calories < floor;
  if (floorApplied) calories = floor;

  const proteinPerKg = PROTEIN_PER_KG[proteinKey(fitnessGoal, direction)];
  const proteinG = proteinPerKg * weightKg;
  const fatG = (calories * FAT_SHARE) / 9;
  const carbsG = Math.max(0, (calories - proteinG * 4 - fatG * 9) / 4); // carbs fill what is left
  const fiberG = (calories / 1000) * FIBER_PER_1000_KCAL;

  const assumptions = [
    'Resting energy uses the Mifflin-St Jeor equation from your age, height, weight and sex.',
    `It is multiplied by ${activityFactor} for your "${activityLevel.replace('_', ' ')}" activity level.`,
    adjustmentPercent === 0
      ? 'No calorie adjustment is applied for your goal.'
      : `Calories are ${adjustmentPercent > 0 ? 'increased' : 'reduced'} by ${Math.abs(adjustmentPercent)}% for your goal.`,
    `Protein is ${proteinPerKg} g per kg of body weight, fat is ${FAT_SHARE * 100}% of calories, carbohydrates make up the rest, and fibre is ${FIBER_PER_1000_KCAL} g per 1,000 kcal.`,
  ];
  if (!profile.sex || sex === 'unspecified') assumptions.push('No sex was given, so a midpoint value was used. Adding it can improve the estimate.');
  if (floorApplied) assumptions.push(`The calculated value was below ${floor} kcal, so ${floor} kcal is used as a conservative minimum.`);

  return {
    ok: true,
    targets: {
      calories: Math.round(calories),
      proteinG: Math.round(proteinG),
      carbsG: Math.round(carbsG),
      fatG: Math.round(fatG),
      fiberG: Math.round(fiberG),
    },
    basis: {
      formula: 'mifflin_st_jeor',
      bmr: Math.round(bmr),
      activityFactor,
      tdee: Math.round(tdee),
      adjustmentPercent,
      floorApplied,
      proteinPerKg,
    },
    inputs: { ageYears, sex, heightCm, weightKg, activityLevel, fitnessGoal, weightDirection: direction },
    assumptions,
  };
}
