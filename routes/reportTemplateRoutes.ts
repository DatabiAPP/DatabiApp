import { Router } from 'express';
import * as controller from '../controllers/reportTemplateController.js';
import { exportLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { reportTemplateSchemas } from '../schemas/report.js';

const router = Router();
router.get('/', controller.listTemplates);
router.post('/', validateRequest(reportTemplateSchemas.create), controller.createTemplate);
router.get('/snapshots', controller.listSnapshots);
router.get('/snapshots/:id', validateRequest(reportTemplateSchemas.byId), controller.getSnapshot);
router.get('/snapshots/:id/download', validateRequest(reportTemplateSchemas.byId), controller.downloadSnapshot);
router.delete('/snapshots/:id', validateRequest(reportTemplateSchemas.byId), controller.deleteSnapshot);
router.post('/snapshots', exportLimiter, validateRequest(reportTemplateSchemas.createSnapshot), controller.createSnapshot);
router.get('/:id', validateRequest(reportTemplateSchemas.byId), controller.getTemplate);
router.put('/:id', validateRequest(reportTemplateSchemas.update), controller.updateTemplate);
router.delete('/:id', validateRequest(reportTemplateSchemas.byId), controller.deleteTemplate);
router.post('/:templateId/snapshots', exportLimiter, validateRequest(reportTemplateSchemas.createSnapshot), controller.createSnapshot);
export default router;
