import { Router } from 'express';
import * as externalDbController from '../controllers/externalDbController.js';

const router = Router();

// Utils
router.get('/pingByDbURL', externalDbController.pingExternalDbByDbURL);

// Cron job (Vercel) - overwrite completo de conexiones con syncMode automatic
router.get('/cron/full-sync', externalDbController.runScheduledFullOverwriteSync);

// Overwrite manual (syncMode manual) de tablas específicas de una conexión
router.post('/manual-sync', externalDbController.runManualTableOverwriteSync);
router.get('/:id/manual-sync-progress', externalDbController.getManualSyncProgress);

// CRUD principal
router.get('/:id', externalDbController.getExternalDbById);
router.post('/', externalDbController.createExternalDb);
router.post('/full', externalDbController.createExternalDbWithTables);
router.put('/:id', externalDbController.updateExternalDb);
router.delete('/:id', externalDbController.deleteExternalDb);

// Operaciones con tablas dentro de la base externa
router.post('/:externalDbId/tables', externalDbController.addTableToExternalDb);
router.put('/:externalDbId/tables/:tableName', externalDbController.updateTableToExternalDb);
router.delete('/:externalDbId/tables/:tableName', externalDbController.removeTableFromExternalDb);

// Upsert incremental por lote: crea o actualiza (por `name`) solo las tablas
// enviadas, sin reemplazar el array `tables` completo (ver PUT /:id).
router.patch('/:id/tables', externalDbController.upsertTablesBatch);

export default router;
