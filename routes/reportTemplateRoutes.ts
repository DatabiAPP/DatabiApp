import { Router } from 'express';
import * as controller from '../controllers/reportTemplateController.js';
import { exportLimiter } from '../middlewares/rateLimiters.js';

const router = Router();
router.get('/', controller.listTemplates);
router.post('/', controller.createTemplate);
router.get('/snapshots', controller.listSnapshots);
router.get('/snapshots/:id', controller.getSnapshot);
router.get('/snapshots/:id/download', controller.downloadSnapshot);
router.delete('/snapshots/:id', controller.deleteSnapshot);
router.post('/snapshots', exportLimiter, controller.createSnapshot);
router.get('/:id', controller.getTemplate);
router.put('/:id', controller.updateTemplate);
router.delete('/:id', controller.deleteTemplate);
router.post('/:templateId/snapshots', exportLimiter, controller.createSnapshot);
export default router;
