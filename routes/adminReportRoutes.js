import { Router } from 'express';
import { exportReport, getReport } from '../controllers/adminReportController.js';
import { requireAdmin, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { exportQuery, reportParams, reportQuery } from '../validators/reportValidators.js';

const router = Router();
router.use(requireAdmin);
router.get('/:report', requirePermission('analytics.view'), validate({ params: reportParams, query: reportQuery }), getReport);
router.get('/:report/export', requirePermission('analytics.export'), validate({ params: reportParams, query: exportQuery }), exportReport);

export default router;
