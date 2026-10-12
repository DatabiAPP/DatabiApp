import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { exportLimiter, reportRunLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { reportSchemas } from '../schemas/report.js';

const router = Router();

router.get('/', validateRequest(reportSchemas.catalog), reportController.getReportCatalog);
router.post('/:reportKey/comparison-years', reportRunLimiter, validateRequest(reportSchemas.run), reportController.getReportComparisonYears);
router.post('/:reportKey/export', exportLimiter, validateRequest(reportSchemas.run), reportController.exportReport);
router.post('/:reportKey/export-file', exportLimiter, validateRequest(reportSchemas.exportFile), reportController.exportReportFile);
router.post('/:reportKey/run', reportRunLimiter, validateRequest(reportSchemas.run), reportController.executeReport);

export default router;
