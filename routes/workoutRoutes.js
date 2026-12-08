import { Router } from 'express';
import { getExercise, listExercises } from '../controllers/exerciseController.js';
import { getPlan, listPlans } from '../controllers/workoutPlanController.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { publicExerciseQuery, publicPlanQuery } from '../validators/workoutValidators.js';

// Public: published exercises and workout plans can be browsed without an account.
export const exerciseRouter = Router();
exerciseRouter.get('/', validate({ query: publicExerciseQuery }), listExercises);
exerciseRouter.get('/:id', validate({ params: idParams }), getExercise);

export const workoutPlanRouter = Router();
workoutPlanRouter.get('/', validate({ query: publicPlanQuery }), listPlans);
workoutPlanRouter.get('/:id', validate({ params: idParams }), getPlan);
