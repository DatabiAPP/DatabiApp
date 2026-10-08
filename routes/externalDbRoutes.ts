import { Router } from 'express';
import * as externalDbController from '../controllers/externalDbController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { exportLimiter, heavyLimiter } from '../middlewares/rateLimiters.js';
import { externalDbParamGuard } from '../middlewares/authorize.js';

const router = Router();

// Cron job (Vercel) - overwrite completo de conexiones con syncMode automatic.
// Es la única ruta pública de este router: se protege con CRON_SECRET, no con sesión.
router.get('/cron/full-sync', externalDbController.runScheduledFullOverwriteSync);

// Todo lo que sigue exige sesión, y las rutas con :id / :externalDbId exigen además que la
// conexión pertenezca a una empresa del usuario.
router.use(requireAuth);
router.param('id', externalDbParamGuard);
router.param('externalDbId', externalDbParamGuard);

// Utils
router.get('/pingByDbURL', exportLimiter, externalDbController.pingExternalDbByDbURL);

// Overwrite manual (syncMode manual) de tablas específicas de una conexión
router.post('/manual-sync', heavyLimiter, externalDbController.runManualTableOverwriteSync);
router.get('/:id/manual-sync-progress', externalDbController.getManualSyncProgress);

// CRUD principal
router.get('/:id', externalDbController.getExternalDbById);
router.post('/', externalDbController.createExternalDb);
router.post('/full', heavyLimiter, externalDbController.createExternalDbWithTables);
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
