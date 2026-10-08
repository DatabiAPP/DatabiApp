import { Router } from 'express';
import * as controller from '../controllers/reportTemplateController.js';

const router = Router();
router.get('/', controller.listTemplates);
router.post('/', controller.createTemplate);
router.get('/snapshots', controller.listSnapshots);
router.get('/snapshots/:id', controller.getSnapshot);
router.get('/snapshots/:id/download', controller.downloadSnapshot);
router.delete('/snapshots/:id', controller.deleteSnapshot);
router.post('/snapshots', controller.createSnapshot);
router.get('/:id', controller.getTemplate);
router.put('/:id', controller.updateTemplate);
router.delete('/:id', controller.deleteTemplate);
router.post('/:templateId/snapshots', controller.createSnapshot);
export default router;
