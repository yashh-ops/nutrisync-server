import { Router } from 'express';
import { getRecipe, listRecipes } from '../controllers/recipeController.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { publicRecipeQuery, recipeDetailQuery } from '../validators/recipeValidators.js';

// Public: published recipes can be browsed without an account.
const router = Router();
router.get('/', validate({ query: publicRecipeQuery }), listRecipes);
router.get('/:id', validate({ params: idParams, query: recipeDetailQuery }), getRecipe);

export default router;
