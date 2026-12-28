import { Router } from 'express';
import * as externalDbController from '../controllers/externalDbController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { exportLimiter, heavyLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { externalDbSchemas } from '../schemas/externalDb.js';
import { sourceHomeCurrencySchemas } from '../schemas/sourceHomeCurrency.js';
import {
  requireAnyCompanyPermission,
  requireCompanyPermission,
  resolveExternalDbCompany,
} from '../middlewares/authorization.js';

const router = Router();

// Cron job (Vercel) - overwrite completo de conexiones con syncMode automatic.
// Es la única ruta pública de este router: se protege con CRON_SECRET, no con sesión.
router.get('/cron/full-sync', externalDbController.runScheduledFullOverwriteSync);

// Todo lo que sigue exige sesión; la autorización por recurso la realiza la fachada.
router.use(requireAuth);

// Utils
router.get(
  '/pingByDbURL',
  exportLimiter,
  validateRequest(externalDbSchemas.ping),
  requireAnyCompanyPermission(
    [
      { resource: 'data_source', action: 'create' },
      { resource: 'data_source', action: 'update' },
    ],
    resolveExternalDbCompany
  ),
  externalDbController.pingExternalDbByDbURL
);

// Overwrite manual (syncMode manual) de tablas específicas de una conexión
router.post('/manual-sync', heavyLimiter, validateRequest(externalDbSchemas.manualSync), requireCompanyPermission('data_source', 'sync', resolveExternalDbCompany), externalDbController.runManualTableOverwriteSync);
router.get('/:id/manual-sync-progress', validateRequest(externalDbSchemas.byId), requireCompanyPermission('data_source', 'sync', resolveExternalDbCompany), externalDbController.getManualSyncProgress);

// Estado e historial persistente de sincronizaciones
router.get('/:id/sync-runs/current', validateRequest(externalDbSchemas.syncCurrent), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getCurrentSyncRun);
router.get('/:id/sync-runs/history', validateRequest(externalDbSchemas.syncHistory), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getSyncHistory);
router.get('/:id/sync-runs/:runId', validateRequest(externalDbSchemas.syncRun), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getSyncRun);
router.get('/:id/sync-runs/:runId/tables/:tableName/rows', validateRequest(externalDbSchemas.syncRows), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getSyncTableRows);
router.post('/:id/sync-runs/:runId/tables/:tableName/retry', heavyLimiter, validateRequest(externalDbSchemas.syncRetry), requireCompanyPermission('data_source', 'sync', resolveExternalDbCompany), externalDbController.retrySyncTable);
router.get('/:id/activity-history', validateRequest(externalDbSchemas.activityHistory), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getActivityHistory);

// CRUD principal
router.get('/:id/home-currency', validateRequest(sourceHomeCurrencySchemas.get), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getHomeCurrency);
router.put('/:id/home-currency', validateRequest(sourceHomeCurrencySchemas.save), requireCompanyPermission('data_source', 'update', resolveExternalDbCompany), externalDbController.putHomeCurrency);
router.get('/:id', validateRequest(externalDbSchemas.byId), requireCompanyPermission('data_source', 'read', resolveExternalDbCompany), externalDbController.getExternalDbById);
router.post('/', validateRequest(externalDbSchemas.create), requireCompanyPermission('data_source', 'create', resolveExternalDbCompany), externalDbController.createExternalDb);
router.post('/full', heavyLimiter, validateRequest(externalDbSchemas.createFull), requireCompanyPermission('data_source', 'create', resolveExternalDbCompany), externalDbController.createExternalDbWithTables);
router.put('/:id', validateRequest(externalDbSchemas.update), requireCompanyPermission('data_source', 'update', resolveExternalDbCompany), externalDbController.updateExternalDb);
router.delete('/:id', validateRequest(externalDbSchemas.byId), requireCompanyPermission('data_source', 'delete', resolveExternalDbCompany), externalDbController.deleteExternalDb);

// Operaciones con tablas dentro de la base externa
router.post('/:externalDbId/tables', validateRequest(externalDbSchemas.addTable), requireCompanyPermission('data_source', 'update', resolveExternalDbCompany), externalDbController.addTableToExternalDb);
router.put('/:externalDbId/tables/:tableName', validateRequest(externalDbSchemas.updateTable), requireCompanyPermission('data_source', 'update', resolveExternalDbCompany), externalDbController.updateTableToExternalDb);
router.delete('/:externalDbId/tables/:tableName', validateRequest(externalDbSchemas.removeTable), requireCompanyPermission('data_source', 'update', resolveExternalDbCompany), externalDbController.removeTableFromExternalDb);

// Upsert incremental por lote: crea o actualiza (por `name`) solo las tablas
// enviadas, sin reemplazar el array `tables` completo (ver PUT /:id).
router.patch('/:id/tables', validateRequest(externalDbSchemas.upsertTables), requireCompanyPermission('data_source', 'update', resolveExternalDbCompany), externalDbController.upsertTablesBatch);

export default router;
