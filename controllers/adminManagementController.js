import { PERMISSIONS, ROLES, ROLE_DEFAULTS } from '../config/permissions.js';
import Admin from '../models/Admin.js';
import { recordAudit } from '../services/auditService.js';
import { getEffectivePermissions, toAdminResponse } from '../services/permissionService.js';
import AppError from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

const NO_ACCESS = { role: null, grantedPermissions: [], revokedPermissions: [] };
const accessOf = (admin) => ({
  role: admin.role,
  grantedPermissions: [...admin.grantedPermissions],
  revokedPermissions: [...admin.revokedPermissions],
});

// ---------- safety rules (read these first; every endpoint below uses them) ----------

async function loadTarget(id) {
  const target = await Admin.findById(id);
  if (!target) throw new AppError(404, 'Administrator not found.', 'NOT_FOUND');
  return target;
}

// Rule 1: you can never change your own role, permissions, or active status.
function assertNotSelf(actor, target, message) {
  if (actor._id.equals(target._id)) throw new AppError(403, message, 'CANNOT_MODIFY_SELF');
}

// Rule 2: only a Super Admin may touch a Super Admin account.
function assertCanManage(actor, target) {
  if (target.role === ROLES.SUPER_ADMIN && actor.role !== ROLES.SUPER_ADMIN) {
    throw new AppError(403, 'Only a Super Admin can manage a Super Admin account.', 'SUPER_ADMIN_PROTECTED');
  }
}

// Rule 3: a non-Super-Admin can only hand out permissions they hold themselves.
// We compare the target's permissions before and after the change and check
// every NEW permission against the actor's own permissions.
function assertNoEscalation(actor, actorPermissions, before, after) {
  if (actor.role === ROLES.SUPER_ADMIN) return;
  if (after.role === ROLES.SUPER_ADMIN) {
    throw new AppError(403, 'Only a Super Admin can assign the Super Admin role.', 'PRIVILEGE_ESCALATION');
  }
  const had = new Set(getEffectivePermissions(before));
  const added = getEffectivePermissions(after).filter((p) => !had.has(p));
  const missing = added.filter((p) => !actorPermissions.includes(p));
  if (missing.length > 0) {
    throw new AppError(
      403,
      `You cannot grant permissions you do not have: ${missing.join(', ')}`,
      'PRIVILEGE_ESCALATION'
    );
  }
}

// Rule 4: at least one active Super Admin must always remain.
async function assertNotLastSuperAdmin(target) {
  if (target.role !== ROLES.SUPER_ADMIN || !target.isActive) return;
  const others = await Admin.countDocuments({
    role: ROLES.SUPER_ADMIN,
    isActive: true,
    _id: { $ne: target._id },
  });
  if (others === 0) {
    throw new AppError(409, 'At least one active Super Admin must remain.', 'LAST_SUPER_ADMIN');
  }
}

// ---------- endpoints ----------

export const rbacMeta = (req, res) => {
  sendSuccess(res, { permissions: PERMISSIONS, roles: Object.values(ROLES), roleDefaults: ROLE_DEFAULTS });
};

export const listAdmins = asyncHandler(async (req, res) => {
  const { page, limit, role, isActive } = req.query;
  const filter = {};
  if (role) filter.role = role;
  if (isActive) filter.isActive = isActive === 'true';

  const [admins, total] = await Promise.all([
    Admin.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Admin.countDocuments(filter),
  ]);
  sendPaginated(res, admins.map(toAdminResponse), { page, limit, total });
});

export const getAdmin = asyncHandler(async (req, res) => {
  const admin = await loadTarget(req.params.id);
  sendSuccess(res, { admin: toAdminResponse(admin) });
});

export const createAdmin = asyncHandler(async (req, res) => {
  const { name, email, password, role, grantedPermissions, revokedPermissions } = req.body;
  assertNoEscalation(req.admin, req.permissions, NO_ACCESS, { role, grantedPermissions, revokedPermissions });

  if (await Admin.exists({ email })) {
    throw new AppError(409, 'An administrator with this email already exists.', 'EMAIL_TAKEN');
  }

  const admin = await Admin.create({
    name, email, password, role, grantedPermissions, revokedPermissions, createdBy: req.admin._id,
  });
  await recordAudit({
    actor: req.admin, req, action: 'admin.create', resourceType: 'Admin', resourceId: admin._id,
    metadata: { email, role, grantedPermissions, revokedPermissions },
  });
  sendSuccess(res, { admin: toAdminResponse(admin) }, 'Administrator created', 201);
});

export const updateAdmin = asyncHandler(async (req, res) => {
  const target = await loadTarget(req.params.id);
  assertCanManage(req.admin, target);

  const { name, email } = req.body;
  if (email && email !== target.email && (await Admin.exists({ email }))) {
    throw new AppError(409, 'An administrator with this email already exists.', 'EMAIL_TAKEN');
  }
  if (name) target.name = name;
  if (email) target.email = email;
  await target.save();

  await recordAudit({
    actor: req.admin, req, action: 'admin.update', resourceType: 'Admin', resourceId: target._id,
    metadata: { fields: Object.keys(req.body) },
  });
  sendSuccess(res, { admin: toAdminResponse(target) }, 'Administrator updated');
});

export const updateAdminAccess = asyncHandler(async (req, res) => {
  const target = await loadTarget(req.params.id);
  assertNotSelf(req.admin, target, 'You cannot change your own role or permissions.');
  assertCanManage(req.admin, target);

  const before = accessOf(target);
  const after = {
    role: req.body.role ?? before.role,
    grantedPermissions: req.body.grantedPermissions ?? before.grantedPermissions,
    revokedPermissions: req.body.revokedPermissions ?? before.revokedPermissions,
  };
  if (after.grantedPermissions.some((p) => after.revokedPermissions.includes(p))) {
    throw new AppError(422, 'A permission cannot be both granted and revoked.', 'PERMISSION_CONFLICT');
  }

  assertNoEscalation(req.admin, req.permissions, before, after);
  if (before.role === ROLES.SUPER_ADMIN && after.role !== ROLES.SUPER_ADMIN) {
    await assertNotLastSuperAdmin(target);
  }

  target.role = after.role;
  target.grantedPermissions = after.grantedPermissions;
  target.revokedPermissions = after.revokedPermissions;
  await target.save();

  await recordAudit({
    actor: req.admin, req, action: 'admin.access_change', resourceType: 'Admin', resourceId: target._id,
    metadata: { email: target.email, before, after },
  });
  sendSuccess(res, { admin: toAdminResponse(target) }, 'Access updated');
});

export const setAdminStatus = asyncHandler(async (req, res) => {
  const target = await loadTarget(req.params.id);
  assertNotSelf(req.admin, target, 'You cannot change your own account status.');
  assertCanManage(req.admin, target);

  const { isActive } = req.body;
  if (!isActive) await assertNotLastSuperAdmin(target);

  target.isActive = isActive;
  if (!isActive) target.tokenVersion += 1; // kicks out existing sessions immediately
  await target.save();

  await recordAudit({
    actor: req.admin, req, action: isActive ? 'admin.reactivate' : 'admin.deactivate',
    resourceType: 'Admin', resourceId: target._id, metadata: { email: target.email },
  });
  sendSuccess(res, { admin: toAdminResponse(target) }, isActive ? 'Administrator reactivated' : 'Administrator deactivated');
});
