import { Router } from 'express';
import { getCurrent, listHistory, recalculate, setManual } from '../controllers/nutritionTargetController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { manualTargetBody, recalculateBody, targetDateQuery, targetHistoryQuery } from '../validators/nutritionValidators.js';

const router = Router();
router.use(requireUser);

router.get('/current', validate({ query: targetDateQuery }), getCurrent);
router.get('/history', validate({ query: targetHistoryQuery }), listHistory);
router.put('/manual', validate({ body: manualTargetBody }), setManual);
router.post('/recalculate', validate({ body: recalculateBody }), recalculate);

export default router;
