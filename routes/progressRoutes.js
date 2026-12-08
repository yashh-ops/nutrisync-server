import { Router } from 'express';
import { z } from 'zod';
import { createGoal, deleteGoal, listGoals, updateGoal } from '../controllers/goalController.js';
import { deleteMeasurement, getOverview, latestMeasurements, listMeasurements, upsertMeasurement } from '../controllers/progressController.js';
import { deleteAccount, exportData } from '../controllers/accountController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createGoalBody, listGoalsQuery, measurementBody, measurementParams, measurementsQuery, overviewQuery, updateGoalBody } from '../validators/progressValidators.js';

export const progressRouter = Router();
progressRouter.use(requireUser);
progressRouter.get('/overview', validate({ query: overviewQuery }), getOverview);
progressRouter.get('/measurements', validate({ query: measurementsQuery }), listMeasurements);
progressRouter.get('/measurements/latest', latestMeasurements); // before "/:id"
progressRouter.put('/measurements', validate({ body: measurementBody }), upsertMeasurement);
progressRouter.delete('/measurements/:id', validate({ params: measurementParams }), deleteMeasurement);

export const goalRouter = Router();
goalRouter.use(requireUser);
goalRouter.get('/', validate({ query: listGoalsQuery }), listGoals);
goalRouter.post('/', validate({ body: createGoalBody }), createGoal);
goalRouter.patch('/:id', validate({ params: idParams, body: updateGoalBody }), updateGoal);
goalRouter.delete('/:id', validate({ params: idParams }), deleteGoal);

export const accountRouter = Router();
accountRouter.use(requireUser);
accountRouter.get('/export', exportData);
accountRouter.post('/delete', validate({ body: z.object({ password: z.string().min(1).max(72) }).strict() }), deleteAccount);
