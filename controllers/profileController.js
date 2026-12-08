import { IMPERIAL_UNITS } from '../config/userOptions.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { getSetting } from '../services/settingsService.js';
import { refreshCalculatedTarget, resolveToday } from '../services/targetService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/response.js';

// Profile fields that feed the target calculation.
const TARGET_INPUT_FIELDS = ['dateOfBirth', 'sex', 'heightCm', 'weightKg', 'activityLevel', 'fitnessGoal', 'weightDirection'];

const describeTarget = ({ status, target, reason, missing, message }) => ({ status, target, reason, missing, message });

export const getProfile = (req, res) => {
  const { name, email, profile, preferences, onboardingCompleted } = req.user.toJSON();
  sendSuccess(res, { name, email, profile, preferences, onboardingCompleted });
};

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, onboardingCompleted, profile = {}, preferences = {}, today } = req.body;
  const dateKey = resolveToday(today); // rejects dates that are not close to today

  // We build the MongoDB update ourselves from validated keys, so users cannot inject operators.
  // null means "remove this optional value".
  // When imperial units are switched off, nobody can newly pick one. Keeping a unit you already use is allowed.
  if (Object.keys(preferences).length > 0 && !(await getSetting('imperialUnitsEnabled'))) {
    for (const [key, value] of Object.entries(preferences)) {
      if (IMPERIAL_UNITS.includes(value) && req.user.preferences?.[key] !== value) {
        throw new AppError(422, 'This unit is not available right now. Please choose a metric unit.', 'UNIT_NOT_AVAILABLE', [{ field: `preferences.${key}`, message: 'Not available' }]);
      }
    }
  }

  const $set = {};
  const $unset = {};
  if (name !== undefined) $set.name = name;
  if (onboardingCompleted !== undefined) $set.onboardingCompleted = onboardingCompleted;
  for (const [key, value] of Object.entries(profile)) {
    if (value === null) $unset[`profile.${key}`] = '';
    else $set[`profile.${key}`] = value;
  }
  for (const [key, value] of Object.entries(preferences)) $set[`preferences.${key}`] = value;

  const update = {};
  if (Object.keys($set).length > 0) update.$set = $set;
  if (Object.keys($unset).length > 0) update.$unset = $unset;

  const user = await User.findByIdAndUpdate(req.user._id, update, { new: true, runValidators: true });

  const affectsTarget = Object.keys(profile).some((key) => TARGET_INPUT_FIELDS.includes(key));
  const target = affectsTarget ? describeTarget(await refreshCalculatedTarget(user, { dateKey })) : undefined;

  sendSuccess(res, { user, target }, 'Profile updated');
});
