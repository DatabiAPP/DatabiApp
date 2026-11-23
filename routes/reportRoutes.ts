import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { exportLimiter, reportRunLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { reportSchemas } from '../schemas/report.js';
import {
  requireCompanyPermission,
  resolveExternalDbCompany,
} from '../middlewares/authorization.js';

const router = Router();

router.get('/', validateRequest(reportSchemas.catalog), requireCompanyPermission('report', 'read', resolveExternalDbCompany), reportController.getReportCatalog);
router.post('/:reportKey/comparison-years', reportRunLimiter, validateRequest(reportSchemas.run), requireCompanyPermission('report', 'run', resolveExternalDbCompany), reportController.getReportComparisonYears);
router.post('/:reportKey/export', exportLimiter, validateRequest(reportSchemas.run), requireCompanyPermission('report', 'export', resolveExternalDbCompany), reportController.exportReport);
router.post('/:reportKey/export-file', exportLimiter, validateRequest(reportSchemas.exportFile), requireCompanyPermission('report', 'export', resolveExternalDbCompany), reportController.exportReportFile);
router.post('/:reportKey/run', reportRunLimiter, validateRequest(reportSchemas.run), requireCompanyPermission('report', 'run', resolveExternalDbCompany), reportController.executeReport);

export default router;
