// Allowed values for profile fields (shared by the model and the validators).
export const SEX_VALUES = ['female', 'male', 'unspecified'];
export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'];
export const FITNESS_GOALS = ['general_nutrition', 'weight_management', 'muscle_building', 'maintenance'];
export const WEIGHT_DIRECTIONS = ['lose', 'gain']; // only used with the weight_management goal
export const DIETARY_PREFERENCES = ['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian', 'gluten_free', 'dairy_free'];
export const WEIGHT_UNITS = ['kg', 'lb'];
export const HEIGHT_UNITS = ['cm', 'ft_in'];
export const VOLUME_UNITS = ['ml', 'fl_oz'];
// The non-metric choices. An admin setting (imperialUnitsEnabled) decides whether people can newly choose them.
export const IMPERIAL_UNITS = ['lb', 'ft_in', 'fl_oz'];

// 'international' is kept for existing data (anything not Indian that has no more specific cuisine).
export const FOOD_CUISINES = ['indian', 'international', 'italian', 'mexican', 'chinese', 'japanese', 'thai', 'korean', 'mediterranean', 'middle_eastern', 'american', 'french'];
export const FOOD_BASE_UNITS = ['g', 'ml']; // nutrition is stored per 100 g or per 100 ml
export const FOOD_STATUSES = ['draft', 'published'];
export const FOOD_SOURCE_KINDS = ['sample', 'reference_database', 'manufacturer_label', 'other'];

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'];

export const MUSCLE_GROUPS = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'core', 'glutes', 'quads', 'hamstrings', 'calves', 'full_body'];
export const EQUIPMENT = ['none', 'dumbbell', 'barbell', 'kettlebell', 'bench', 'pull_up_bar', 'resistance_band', 'cardio_machine'];
export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'];
export const EXERCISE_CATEGORIES = ['strength', 'core', 'cardio', 'mobility'];
// How an exercise is measured: bodyweight reps, weight + reps, time (seconds), or distance (metres, optional time).
export const MEASUREMENT_TYPES = ['reps', 'weight_reps', 'time', 'distance'];
export const WORKOUT_GOALS = ['general_fitness', 'strength', 'muscle_building', 'endurance'];

// Body measurements. Stored in SI-ish units: weight in kg, lengths in cm, body fat in percent.
export const MEASUREMENT_METRICS = ['weight', 'waist', 'chest', 'hips', 'arm', 'thigh', 'body_fat'];
export const METRIC_LIMITS = {
  weight: [20, 500], waist: [30, 250], chest: [40, 250], hips: [40, 250], arm: [10, 100], thigh: [20, 150], body_fat: [3, 60],
};
export const GOAL_TYPES = ['nutrition_days', 'hydration_days', 'workouts_per_week', 'measurement_target'];
// The most a weekly target can be.
export const GOAL_TARGET_MAX = { nutrition_days: 7, hydration_days: 7, workouts_per_week: 14 };
