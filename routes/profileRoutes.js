import { Router } from 'express';
import { getProfile, updateProfile } from '../controllers/profileController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateProfileBody } from '../validators/profileValidators.js';

const router = Router();
router.use(requireUser);

router.get('/', getProfile);
router.patch('/', validate({ body: updateProfileBody }), updateProfile);

export default router;
