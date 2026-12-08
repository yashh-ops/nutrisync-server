// Single source of truth for roles and permissions.
// Permission identifiers look like "module.action".

export const PERMISSIONS = Object.freeze([
  'users.view',
  'users.update',
  'users.suspend',
  'users.delete',
  'nutrition.view',
  'nutrition.create',
  'nutrition.update',
  'nutrition.delete',
  'nutrition.publish',
  'workouts.view',
  'workouts.create',
  'workouts.update',
  'workouts.delete',
  'workouts.publish',
  'content.view',
  'content.update',
  'content.publish',
  'analytics.view',
  'analytics.export',
  'admins.view',
  'admins.create',
  'admins.update',
  'admins.deactivate',
  'admins.assign_roles',
  'settings.view',
  'settings.update',
  'audit_logs.view',
]);

export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  NUTRITION_ADMIN: 'nutrition_admin',
  WORKOUT_ADMIN: 'workout_admin',
});

// Defaults for each role. The Super Admin always has every permission
// (see services/permissionService.js), so it is not listed here.
export const ROLE_DEFAULTS = Object.freeze({
  [ROLES.NUTRITION_ADMIN]: Object.freeze([
    'users.view',
    'nutrition.view',
    'nutrition.create',
    'nutrition.update',
    'nutrition.delete',
    'nutrition.publish',
    'content.view',
    'analytics.view',
  ]),
  [ROLES.WORKOUT_ADMIN]: Object.freeze([
    'users.view',
    'workouts.view',
    'workouts.create',
    'workouts.update',
    'workouts.delete',
    'workouts.publish',
    'content.view',
    'analytics.view',
  ]),
});
