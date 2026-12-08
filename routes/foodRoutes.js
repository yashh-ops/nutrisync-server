import { Router } from 'express';
import { calculateFood, getFood, listCategories, listFoods } from '../controllers/foodController.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { nutritionQuery, publicFoodQuery } from '../validators/foodValidators.js';

// Public: published foods can be browsed without an account.
const router = Router();

router.get('/', validate({ query: publicFoodQuery }), listFoods);
router.get('/:id', validate({ params: idParams }), getFood);
router.get('/:id/nutrition', validate({ params: idParams, query: nutritionQuery }), calculateFood);

export const categoryRouter = Router();
categoryRouter.get('/', listCategories);

export default router;
