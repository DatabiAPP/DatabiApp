import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';
import { exportLimiter, reportRunLimiter } from '../middlewares/rateLimiters.js';

const router = Router();

router.get('/', reportController.getReportCatalog);
router.post('/:reportKey/export', exportLimiter, reportController.exportReport);
router.post('/:reportKey/export-file', exportLimiter, reportController.exportReportFile);
router.post('/:reportKey/run', reportRunLimiter, reportController.executeReport);

export default router;
