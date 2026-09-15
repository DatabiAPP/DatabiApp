import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';

const router = Router();

router.get('/', reportController.getReportCatalog);
router.post('/:reportKey/export', reportController.exportReport);
router.post('/:reportKey/run', reportController.executeReport);

export default router;
