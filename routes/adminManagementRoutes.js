import { Router } from 'express';
import { listAuditLogs } from '../controllers/auditLogController.js';
import {
  createAdmin, getAdmin, listAdmins, rbacMeta, setAdminStatus, updateAdmin, updateAdminAccess,
} from '../controllers/adminManagementController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  auditLogQuery, createAdminBody, listAdminsQuery, statusBody, updateAccessBody, updateAdminBody,
} from '../validators/adminValidators.js';
import { idParams } from '../validators/common.js';

const router = Router();

// Everything below requires a valid admin session; each route then checks its own permission.
router.use(requireAdmin);

router.get('/rbac/meta', requirePermission('admins.view'), rbacMeta);
router.get('/audit-logs', requirePermission('audit_logs.view'), validate({ query: auditLogQuery }), listAuditLogs);

router.get('/admins', requirePermission('admins.view'), validate({ query: listAdminsQuery }), listAdmins);
router.post(
  '/admins',
  requirePermission('admins.create', 'admins.assign_roles'),
  validate({ body: createAdminBody }),
  createAdmin
);
router.get('/admins/:id', requirePermission('admins.view'), validate({ params: idParams }), getAdmin);
router.patch(
  '/admins/:id',
  requirePermission('admins.update'),
  validate({ params: idParams, body: updateAdminBody }),
  updateAdmin
);
router.patch(
  '/admins/:id/access',
  requirePermission('admins.assign_roles'),
  validate({ params: idParams, body: updateAccessBody }),
  updateAdminAccess
);
router.patch(
  '/admins/:id/status',
  requirePermission('admins.deactivate'),
  validate({ params: idParams, body: statusBody }),
  setAdminStatus
);

export default router;
