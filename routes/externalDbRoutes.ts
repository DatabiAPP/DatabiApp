import { Router } from 'express';
import * as externalDbController from '../controllers/externalDbController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { exportLimiter, heavyLimiter } from '../middlewares/rateLimiters.js';
import { externalDbParamGuard } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { externalDbSchemas } from '../schemas/externalDb.js';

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
router.get('/pingByDbURL', exportLimiter, validateRequest(externalDbSchemas.ping), externalDbController.pingExternalDbByDbURL);

// Overwrite manual (syncMode manual) de tablas específicas de una conexión
router.post('/manual-sync', heavyLimiter, validateRequest(externalDbSchemas.manualSync), externalDbController.runManualTableOverwriteSync);
router.get('/:id/manual-sync-progress', validateRequest(externalDbSchemas.byId), externalDbController.getManualSyncProgress);

// CRUD principal
router.get('/:id', validateRequest(externalDbSchemas.byId), externalDbController.getExternalDbById);
router.post('/', validateRequest(externalDbSchemas.create), externalDbController.createExternalDb);
router.post('/full', heavyLimiter, validateRequest(externalDbSchemas.createFull), externalDbController.createExternalDbWithTables);
router.put('/:id', validateRequest(externalDbSchemas.update), externalDbController.updateExternalDb);
router.delete('/:id', validateRequest(externalDbSchemas.byId), externalDbController.deleteExternalDb);

// Operaciones con tablas dentro de la base externa
router.post('/:externalDbId/tables', validateRequest(externalDbSchemas.addTable), externalDbController.addTableToExternalDb);
router.put('/:externalDbId/tables/:tableName', validateRequest(externalDbSchemas.updateTable), externalDbController.updateTableToExternalDb);
router.delete('/:externalDbId/tables/:tableName', validateRequest(externalDbSchemas.removeTable), externalDbController.removeTableFromExternalDb);

// Upsert incremental por lote: crea o actualiza (por `name`) solo las tablas
// enviadas, sin reemplazar el array `tables` completo (ver PUT /:id).
router.patch('/:id/tables', validateRequest(externalDbSchemas.upsertTables), externalDbController.upsertTablesBatch);

export default router;
