import { Router } from 'express';
import { changePassword, login, logout, me } from '../controllers/adminAuthController.js';
import { requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { adminChangePasswordBody, adminLoginBody } from '../validators/adminValidators.js';

const router = Router();

router.post('/login', validate({ body: adminLoginBody }), login);
router.post('/logout', logout);
router.get('/me', requireAdmin, me);
router.patch('/password', requireAdmin, validate({ body: adminChangePasswordBody }), changePassword);

export default router;
