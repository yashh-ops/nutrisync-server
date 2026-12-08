import { Router } from 'express';
import {
  createContent, deleteContent, getContent, listContent, publicContent, publishContent, unpublishContent, updateContent,
} from '../controllers/contentController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { adminContentListQuery, createContentBody, updateContentBody } from '../validators/contentValidators.js';

// Anyone can read what is live (published and inside its schedule). Not behind the public-browsing setting:
// the landing page and its navigation must always load.
export const publicContentRouter = Router();
publicContentRouter.get('/', publicContent);

export const adminContentRouter = Router();
adminContentRouter.use(requireAdmin);
adminContentRouter.get('/', requirePermission('content.view'), validate({ query: adminContentListQuery }), listContent);
adminContentRouter.post('/', requirePermission('content.update'), validate({ body: createContentBody }), createContent);
adminContentRouter.get('/:id', requirePermission('content.view'), validate({ params: idParams }), getContent);
adminContentRouter.patch('/:id', requirePermission('content.update'), validate({ params: idParams, body: updateContentBody }), updateContent);
adminContentRouter.delete('/:id', requirePermission('content.update'), validate({ params: idParams }), deleteContent);
adminContentRouter.post('/:id/publish', requirePermission('content.publish'), validate({ params: idParams }), publishContent);
adminContentRouter.post('/:id/unpublish', requirePermission('content.publish'), validate({ params: idParams }), unpublishContent);
