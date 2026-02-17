import { Router } from 'express';
import * as tableDataController from '../controllers/tableDataController.ts';

const router = Router();

// GET /table-data/:externalDbId/:tableName?page=1&limit=20&sortBy=field&sortOrder=asc&search=query
router.get('/:externalDbId/:tableName', tableDataController.getTableData);

// GET /table-data/:externalDbId/:tableName/schema
router.get('/:externalDbId/:tableName/schema', tableDataController.getTableSchema);

// GET /table-data/:externalDbId/:tableName/columns
router.get('/:externalDbId/:tableName/columns', tableDataController.getTableColumns);

export default router;
