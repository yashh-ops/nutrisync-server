import { Router } from 'express';
import { addEntry, deleteEntry, getDay, getRecent, getSummary, updateEntry } from '../controllers/mealController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { addEntryBody, dayQuery, recentQuery, summaryQuery, updateEntryBody } from '../validators/mealValidators.js';

const router = Router();
router.use(requireUser);

router.get('/', validate({ query: dayQuery }), getDay);
router.get('/recent', validate({ query: recentQuery }), getRecent);
router.get('/summary', validate({ query: summaryQuery }), getSummary);
router.post('/entries', validate({ body: addEntryBody }), addEntry);
router.patch('/entries/:id', validate({ params: idParams, body: updateEntryBody }), updateEntry);
router.delete('/entries/:id', validate({ params: idParams }), deleteEntry);

export default router;
