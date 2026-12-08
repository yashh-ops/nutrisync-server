import { Router } from 'express';
import {
  createRecipe, deleteRecipe, getRecipe, listRecipes, publishRecipe, unpublishRecipe, updateRecipe,
} from '../controllers/adminRecipeController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { adminRecipeListQuery, createRecipeBody, updateRecipeBody } from '../validators/recipeValidators.js';

const router = Router();
router.use(requireAdmin);

router.get('/', requirePermission('nutrition.view'), validate({ query: adminRecipeListQuery }), listRecipes);
router.post('/', requirePermission('nutrition.create'), validate({ body: createRecipeBody }), createRecipe);
router.get('/:id', requirePermission('nutrition.view'), validate({ params: idParams }), getRecipe);
router.patch('/:id', requirePermission('nutrition.update'), validate({ params: idParams, body: updateRecipeBody }), updateRecipe);
router.delete('/:id', requirePermission('nutrition.delete'), validate({ params: idParams }), deleteRecipe);
router.post('/:id/publish', requirePermission('nutrition.publish'), validate({ params: idParams }), publishRecipe);
router.post('/:id/unpublish', requirePermission('nutrition.publish'), validate({ params: idParams }), unpublishRecipe);

export default router;
