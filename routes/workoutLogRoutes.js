import { Router } from 'express';
import { createFromPlan, createWorkout, deleteWorkout, getWorkout, listWorkouts, updateWorkout } from '../controllers/myWorkoutController.js';
import {
  addExercise, deleteSession, finishSession, getExerciseHistory, getSession, getSummary, listSessions, removeExercise, saveSets, startSession,
} from '../controllers/workoutSessionController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams, paginationQuery } from '../validators/common.js';
import { summaryQuery } from '../validators/mealValidators.js';
import {
  addExerciseBody, createMyWorkoutBody, exerciseHistoryParams, finishBody, fromPlanBody, listSessionsQuery, sessionEntryParams, setsBody, startSessionBody, updateMyWorkoutBody,
} from '../validators/workoutLogValidators.js';
import { z } from 'zod';

export const myWorkoutRouter = Router();
myWorkoutRouter.use(requireUser);
myWorkoutRouter.get('/', validate({ query: z.object({ ...paginationQuery }).strict() }), listWorkouts);
myWorkoutRouter.post('/', validate({ body: createMyWorkoutBody }), createWorkout);
myWorkoutRouter.post('/from-plan', validate({ body: fromPlanBody }), createFromPlan); // before "/:id"
myWorkoutRouter.get('/:id', validate({ params: idParams }), getWorkout);
myWorkoutRouter.patch('/:id', validate({ params: idParams, body: updateMyWorkoutBody }), updateWorkout);
myWorkoutRouter.delete('/:id', validate({ params: idParams }), deleteWorkout);

export const sessionRouter = Router();
sessionRouter.use(requireUser);
sessionRouter.get('/', validate({ query: listSessionsQuery }), listSessions);
sessionRouter.post('/', validate({ body: startSessionBody }), startSession);
sessionRouter.get('/summary', validate({ query: summaryQuery }), getSummary); // before "/:id"
sessionRouter.get('/exercise-history/:exerciseId', validate({ params: exerciseHistoryParams }), getExerciseHistory);
sessionRouter.get('/:id', validate({ params: idParams }), getSession);
sessionRouter.delete('/:id', validate({ params: idParams }), deleteSession);
sessionRouter.post('/:id/finish', validate({ params: idParams, body: finishBody }), finishSession);
sessionRouter.post('/:id/exercises', validate({ params: idParams, body: addExerciseBody }), addExercise);
sessionRouter.delete('/:id/exercises/:entryId', validate({ params: sessionEntryParams }), removeExercise);
sessionRouter.put('/:id/exercises/:entryId/sets', validate({ params: sessionEntryParams, body: setsBody }), saveSets);
