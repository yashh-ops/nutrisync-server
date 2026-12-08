import { Router } from 'express';
import { changePassword, login, logout, logoutAll, me, register } from '../controllers/authController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { changePasswordBody, loginBody, registerBody } from '../validators/authValidators.js';

const router = Router();

router.post('/register', validate({ body: registerBody }), register);
router.post('/login', validate({ body: loginBody }), login);
router.post('/logout', logout);
router.get('/me', requireUser, me);
router.patch('/password', requireUser, validate({ body: changePasswordBody }), changePassword);
router.post('/logout-all', requireUser, logoutAll);

export default router;
