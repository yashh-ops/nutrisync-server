import { Router } from 'express';
import { getDashboard } from '../controllers/adminDashboardController.js';
import { deleteUser, getUser, listUsers, setUserStatus } from '../controllers/adminUserController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { adminUserListQuery, deleteUserBody, setUserStatusBody } from '../validators/adminUserValidators.js';

export const adminDashboardRouter = Router();
adminDashboardRouter.use(requireAdmin);
adminDashboardRouter.get('/', getDashboard); // which sections appear depends on the admin's permissions

export const adminUserRouter = Router();
adminUserRouter.use(requireAdmin);
adminUserRouter.get('/', requirePermission('users.view'), validate({ query: adminUserListQuery }), listUsers);
adminUserRouter.get('/:id', requirePermission('users.view'), validate({ params: idParams }), getUser);
adminUserRouter.patch('/:id/status', requirePermission('users.suspend'), validate({ params: idParams, body: setUserStatusBody }), setUserStatus);
adminUserRouter.post('/:id/delete', requirePermission('users.delete'), validate({ params: idParams, body: deleteUserBody }), deleteUser);
