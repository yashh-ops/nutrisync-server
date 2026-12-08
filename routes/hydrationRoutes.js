import { Router } from 'express';
import { addEntry, deleteEntry, getDay, getSummary, setTarget, updateEntry } from '../controllers/hydrationController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { addHydrationBody, targetBody, updateHydrationBody } from '../validators/hydrationValidators.js';
import { dayQuery, summaryQuery } from '../validators/mealValidators.js';

const router = Router();
router.use(requireUser);

router.get('/', validate({ query: dayQuery }), getDay);
router.get('/summary', validate({ query: summaryQuery }), getSummary);
router.post('/entries', validate({ body: addHydrationBody }), addEntry);
router.patch('/entries/:id', validate({ params: idParams, body: updateHydrationBody }), updateEntry);
router.delete('/entries/:id', validate({ params: idParams }), deleteEntry);
router.put('/target', validate({ body: targetBody }), setTarget);

export default router;
