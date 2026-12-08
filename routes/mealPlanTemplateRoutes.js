import { Router } from 'express';
import {
  createTemplate, deleteTemplate, getPublicTemplate, getTemplate, listPublicTemplates, listTemplates, publishTemplate, unpublishTemplate, updateTemplate,
} from '../controllers/mealPlanTemplateController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { adminTemplateListQuery, createTemplateBody, publicTemplateListQuery, updateTemplateBody } from '../validators/mealPlanTemplateValidators.js';

// Public: mounted behind publicContentGate (like recipes), so the "public browsing" setting applies.
export const publicTemplateRouter = Router();
publicTemplateRouter.get('/', validate({ query: publicTemplateListQuery }), listPublicTemplates);
publicTemplateRouter.get('/:id', validate({ params: idParams }), getPublicTemplate);

// Admin: uses the nutrition permissions, because templates are made of recipes.
export const adminTemplateRouter = Router();
adminTemplateRouter.use(requireAdmin);
adminTemplateRouter.get('/', requirePermission('nutrition.view'), validate({ query: adminTemplateListQuery }), listTemplates);
adminTemplateRouter.post('/', requirePermission('nutrition.create'), validate({ body: createTemplateBody }), createTemplate);
adminTemplateRouter.get('/:id', requirePermission('nutrition.view'), validate({ params: idParams }), getTemplate);
adminTemplateRouter.patch('/:id', requirePermission('nutrition.update'), validate({ params: idParams, body: updateTemplateBody }), updateTemplate);
adminTemplateRouter.delete('/:id', requirePermission('nutrition.delete'), validate({ params: idParams }), deleteTemplate);
adminTemplateRouter.post('/:id/publish', requirePermission('nutrition.publish'), validate({ params: idParams }), publishTemplate);
adminTemplateRouter.post('/:id/unpublish', requirePermission('nutrition.publish'), validate({ params: idParams }), unpublishTemplate);
