import { DEFAULT_TARGET_ML, targetOn } from './hydrationService.js';

// Returns a function: date -> the water target (ml) that applied that day for this user.
// `defaultMl` is the platform default for people who never chose their own target.
export const hydrationTargetFor = (user, defaultMl = DEFAULT_TARGET_ML) => (dateKey) => targetOn(user.hydrationTargets, dateKey, defaultMl).ml;
