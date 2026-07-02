import { Router } from 'express';
import * as externalDbController from '../controllers/externalDbController.js';

const router = Router();

// Utils
router.get('/pingByDbURL', externalDbController.pingExternalDbByDbURL);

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

export default router;
