import Goal from '../models/Goal.js';
import HydrationLog from '../models/HydrationLog.js';
import MealLog from '../models/MealLog.js';
import MealPlan from '../models/MealPlan.js';
import NutritionTarget from '../models/NutritionTarget.js';
import ProgressMeasurement from '../models/ProgressMeasurement.js';
import User from '../models/User.js';
import UserWorkout from '../models/UserWorkout.js';
import WorkoutSession from '../models/WorkoutSession.js';

// Everything a user owns. Export and deletion (by the user or by an admin) all use this one list,
// so they always cover exactly the same data.
export const USER_DATA = [
  ['nutritionTargets', NutritionTarget], ['mealLogs', MealLog], ['hydrationLogs', HydrationLog], ['goals', Goal],
  ['bodyMeasurements', ProgressMeasurement], ['workoutSessions', WorkoutSession], ['savedWorkouts', UserWorkout], ['mealPlans', MealPlan],
];

export async function deleteAccountAndData(userId) {
  for (const [, Model] of USER_DATA) await Model.deleteMany({ user: userId });
  await User.deleteOne({ _id: userId });
}
