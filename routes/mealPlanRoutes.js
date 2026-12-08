import { Router } from 'express';
import {
  addItem, createPlan, deleteItem, deletePlan, getPlan, getShoppingList, listPlans, updateItem, updatePlan,
} from '../controllers/mealPlanController.js';
import { copyTemplate } from '../controllers/mealPlanTemplateController.js';
import { requireUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { copyTemplateBody } from '../validators/mealPlanTemplateValidators.js';
import {
  addItemBody, createPlanBody, itemParams, listPlansQuery, shoppingListQuery, updateItemBody, updatePlanBody,
} from '../validators/mealPlanValidators.js';

const router = Router();
router.use(requireUser);

router.get('/', validate({ query: listPlansQuery }), listPlans);
router.post('/', validate({ body: createPlanBody }), createPlan);
router.post('/from-template', validate({ body: copyTemplateBody }), copyTemplate); // before "/:id"
router.get('/shopping-list', validate({ query: shoppingListQuery }), getShoppingList); // before "/:id"
router.get('/:id', validate({ params: idParams }), getPlan);
router.patch('/:id', validate({ params: idParams, body: updatePlanBody }), updatePlan);
router.delete('/:id', validate({ params: idParams }), deletePlan);
router.post('/:id/items', validate({ params: idParams, body: addItemBody }), addItem);
router.patch('/:id/items/:itemId', validate({ params: itemParams, body: updateItemBody }), updateItem);
router.delete('/:id/items/:itemId', validate({ params: itemParams }), deleteItem);

export default router;
