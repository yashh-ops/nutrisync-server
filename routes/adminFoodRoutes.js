import { Router } from 'express';
import {
  createCategory, deleteCategory, listCategories, updateCategory,
} from '../controllers/adminFoodCategoryController.js';
import {
  createFood, deleteFood, getFood, listFoods, publishFood, unpublishFood, updateFood,
} from '../controllers/adminFoodController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import {
  adminFoodListQuery, createCategoryBody, createFoodBody, updateCategoryBody, updateFoodBody,
} from '../validators/foodValidators.js';

export const adminFoodRouter = Router();
adminFoodRouter.use(requireAdmin);

adminFoodRouter.get('/', requirePermission('nutrition.view'), validate({ query: adminFoodListQuery }), listFoods);
adminFoodRouter.post('/', requirePermission('nutrition.create'), validate({ body: createFoodBody }), createFood);
adminFoodRouter.get('/:id', requirePermission('nutrition.view'), validate({ params: idParams }), getFood);
adminFoodRouter.patch('/:id', requirePermission('nutrition.update'), validate({ params: idParams, body: updateFoodBody }), updateFood);
adminFoodRouter.delete('/:id', requirePermission('nutrition.delete'), validate({ params: idParams }), deleteFood);
adminFoodRouter.post('/:id/publish', requirePermission('nutrition.publish'), validate({ params: idParams }), publishFood);
adminFoodRouter.post('/:id/unpublish', requirePermission('nutrition.publish'), validate({ params: idParams }), unpublishFood);

export const adminCategoryRouter = Router();
adminCategoryRouter.use(requireAdmin);

adminCategoryRouter.get('/', requirePermission('nutrition.view'), listCategories);
adminCategoryRouter.post('/', requirePermission('nutrition.create'), validate({ body: createCategoryBody }), createCategory);
adminCategoryRouter.patch('/:id', requirePermission('nutrition.update'), validate({ params: idParams, body: updateCategoryBody }), updateCategory);
adminCategoryRouter.delete('/:id', requirePermission('nutrition.delete'), validate({ params: idParams }), deleteCategory);
