import { Router } from 'express';
import * as controller from '../controllers/reportTemplateController.js';
import { exportLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { reportTemplateSchemas } from '../schemas/report.js';
import {
  requireAllCompanyPermissions,
  requireCompanyPermission,
  resolveReportTemplateCompany,
} from '../middlewares/authorization.js';

const router = Router();
router.get('/', validateRequest(reportTemplateSchemas.list), requireCompanyPermission('report_template', 'read', resolveReportTemplateCompany), controller.listTemplates);
router.post('/', validateRequest(reportTemplateSchemas.create), requireCompanyPermission('report_template', 'create', resolveReportTemplateCompany), controller.createTemplate);
router.get('/snapshots', validateRequest(reportTemplateSchemas.listSnapshots), requireCompanyPermission('report_snapshot', 'read', resolveReportTemplateCompany), controller.listSnapshots);
router.get('/snapshots/:id', validateRequest(reportTemplateSchemas.byId), requireCompanyPermission('report_snapshot', 'read', resolveReportTemplateCompany), controller.getSnapshot);
router.get('/snapshots/:id/download', validateRequest(reportTemplateSchemas.downloadSnapshot), requireCompanyPermission('report_snapshot', 'download', resolveReportTemplateCompany), controller.downloadSnapshot);
router.delete('/snapshots/:id', validateRequest(reportTemplateSchemas.byId), requireCompanyPermission('report_snapshot', 'delete', resolveReportTemplateCompany), controller.deleteSnapshot);
router.post('/snapshots/bulk-download', exportLimiter, validateRequest(reportTemplateSchemas.bulkSnapshots), requireCompanyPermission('report_snapshot', 'download', resolveReportTemplateCompany), controller.bulkDownloadSnapshots);
router.post('/snapshots/bulk-email', exportLimiter, validateRequest(reportTemplateSchemas.bulkSnapshots), requireCompanyPermission('report_snapshot', 'download', resolveReportTemplateCompany), controller.emailSnapshots);
router.post('/snapshots/bulk-delete', validateRequest(reportTemplateSchemas.bulkSnapshots), requireCompanyPermission('report_snapshot', 'delete', resolveReportTemplateCompany), controller.bulkDeleteSnapshots);
router.post(
  '/snapshots',
  exportLimiter,
  validateRequest(reportTemplateSchemas.createSnapshot),
  requireAllCompanyPermissions(
    [
      { resource: 'report', action: 'run' },
      { resource: 'report_snapshot', action: 'create' },
    ],
    resolveReportTemplateCompany
  ),
  controller.createSnapshot
);
router.get('/:id', validateRequest(reportTemplateSchemas.byId), requireCompanyPermission('report_template', 'read', resolveReportTemplateCompany), controller.getTemplate);
router.put('/:id', validateRequest(reportTemplateSchemas.update), requireCompanyPermission('report_template', 'update', resolveReportTemplateCompany), controller.updateTemplate);
router.delete(
  '/:id',
  validateRequest(reportTemplateSchemas.byId),
  requireAllCompanyPermissions(
    [
      { resource: 'report_template', action: 'delete' },
      { resource: 'report_snapshot', action: 'delete' },
    ],
    resolveReportTemplateCompany
  ),
  controller.deleteTemplate
);
router.post(
  '/:templateId/snapshots',
  exportLimiter,
  validateRequest(reportTemplateSchemas.createSnapshot),
  requireAllCompanyPermissions(
    [
      { resource: 'report', action: 'run' },
      { resource: 'report_snapshot', action: 'create' },
    ],
    resolveReportTemplateCompany
  ),
  controller.createSnapshot
);
export default router;
