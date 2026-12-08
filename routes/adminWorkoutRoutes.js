import { Router } from 'express';
import {
  createExercise, deleteExercise, getExercise, listExercises, publishExercise, unpublishExercise, updateExercise,
} from '../controllers/adminExerciseController.js';
import {
  createPlan, deletePlan, getPlan, listPlans, publishPlan, unpublishPlan, updatePlan,
} from '../controllers/adminWorkoutPlanController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import {
  adminExerciseListQuery, adminPlanListQuery, createExerciseBody, createPlanBody, updateExerciseBody, updatePlanBody,
} from '../validators/workoutValidators.js';

export const adminExerciseRouter = Router();
adminExerciseRouter.use(requireAdmin);
adminExerciseRouter.get('/', requirePermission('workouts.view'), validate({ query: adminExerciseListQuery }), listExercises);
adminExerciseRouter.post('/', requirePermission('workouts.create'), validate({ body: createExerciseBody }), createExercise);
adminExerciseRouter.get('/:id', requirePermission('workouts.view'), validate({ params: idParams }), getExercise);
adminExerciseRouter.patch('/:id', requirePermission('workouts.update'), validate({ params: idParams, body: updateExerciseBody }), updateExercise);
adminExerciseRouter.delete('/:id', requirePermission('workouts.delete'), validate({ params: idParams }), deleteExercise);
adminExerciseRouter.post('/:id/publish', requirePermission('workouts.publish'), validate({ params: idParams }), publishExercise);
adminExerciseRouter.post('/:id/unpublish', requirePermission('workouts.publish'), validate({ params: idParams }), unpublishExercise);

export const adminPlanRouter = Router();
adminPlanRouter.use(requireAdmin);
adminPlanRouter.get('/', requirePermission('workouts.view'), validate({ query: adminPlanListQuery }), listPlans);
adminPlanRouter.post('/', requirePermission('workouts.create'), validate({ body: createPlanBody }), createPlan);
adminPlanRouter.get('/:id', requirePermission('workouts.view'), validate({ params: idParams }), getPlan);
adminPlanRouter.patch('/:id', requirePermission('workouts.update'), validate({ params: idParams, body: updatePlanBody }), updatePlan);
adminPlanRouter.delete('/:id', requirePermission('workouts.delete'), validate({ params: idParams }), deletePlan);
adminPlanRouter.post('/:id/publish', requirePermission('workouts.publish'), validate({ params: idParams }), publishPlan);
adminPlanRouter.post('/:id/unpublish', requirePermission('workouts.publish'), validate({ params: idParams }), unpublishPlan);
