import { Router } from 'express';
import { z } from 'zod';
import { listSettings, publicSettings, updateSetting } from '../controllers/settingsController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

// Anyone may read the few non-sensitive values the app needs to explain itself.
export const publicSettingsRouter = Router();
publicSettingsRouter.get('/public', publicSettings);

export const adminSettingsRouter = Router();
adminSettingsRouter.use(requireAdmin);
adminSettingsRouter.get('/', requirePermission('settings.view'), listSettings);
adminSettingsRouter.put(
  '/:key',
  requirePermission('settings.update'),
  validate({ params: z.object({ key: z.string().regex(/^[A-Za-z]{1,40}$/) }).strict(), body: z.object({ value: z.union([z.boolean(), z.number()]) }).strict() }),
  updateSetting
);
