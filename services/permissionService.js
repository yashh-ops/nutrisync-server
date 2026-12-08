import { PERMISSIONS, ROLES, ROLE_DEFAULTS } from '../config/permissions.js';

// Effective permissions = (role defaults + granted) - revoked.
// - Revoked always wins over granted.
// - Super Admin always gets everything; overrides are ignored so nobody can
//   accidentally lock the top account out of the system.
// Works with Mongoose documents and plain objects ({ role, grantedPermissions, revokedPermissions }).
export function getEffectivePermissions(admin) {
  if (admin.role === ROLES.SUPER_ADMIN) return [...PERMISSIONS];

  const result = new Set(ROLE_DEFAULTS[admin.role] ?? []);
  for (const permission of admin.grantedPermissions ?? []) result.add(permission);
  for (const permission of admin.revokedPermissions ?? []) result.delete(permission);
  return [...result];
}

export function toAdminResponse(admin) {
  return { ...admin.toJSON(), effectivePermissions: getEffectivePermissions(admin) };
}
