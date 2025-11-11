import { Router } from 'express';
import * as externalDbController from '../controllers/externalDbController.ts';

const router = Router();

// CRUD principal
router.get('/:id', externalDbController.getExternalDbById);
router.post('/', externalDbController.createExternalDb);
router.put('/:id', externalDbController.updateExternalDb);
router.delete('/:id', externalDbController.deleteExternalDb);

// Operaciones con tablas dentro de la base externa
router.post('/:externalDbId/tables', externalDbController.addTableToExternalDb);
router.delete('/:externalDbId/tables/:tableName', externalDbController.removeTableFromExternalDb);

export default router;
// Re-export from the new-cased routes file to keep compatibility while we migrate file names
// Deprecated: use routes/externalDbRoutes.ts (lowercase 'b')
export {};

