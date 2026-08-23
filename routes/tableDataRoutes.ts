import { Router } from 'express';
import * as tableDataController from '../controllers/tableDataController.js';

const router = Router();

// GET /table-data/:externalDbId/:tableName?page=1&limit=20&sortBy=field&sortOrder=asc&search=query
router.get('/:externalDbId/:tableName', tableDataController.getTableData);

// GET /table-data/:externalDbId/:tableName/schema
router.get('/:externalDbId/:tableName/schema', tableDataController.getTableSchema);

// GET /table-data/:externalDbId/:tableName/columns
router.get('/:externalDbId/:tableName/columns', tableDataController.getTableColumns);

// GET /table-data/:externalDbId/:tableName/parameter-template
router.get(
  '/:externalDbId/:tableName/parameter-template',
  tableDataController.getParameterTableTemplate
);

// GET /table-data/:externalDbId/:tableName/full-schema
router.get('/:externalDbId/:tableName/full-schema', tableDataController.getTableFullSchema);

// GET /table-data/:externalDbId/:tableName/all-params-template
router.get(
  '/:externalDbId/:tableName/all-params-template',
  tableDataController.getAllParamsTemplate
);

// GET /table-data/:externalDbId/:tableName/:paramName/missing-count
router.get(
  '/:externalDbId/:tableName/:paramName/missing-count',
  tableDataController.getMissingCount
);

// PATCH /table-data/:externalDbId/:tableName/:rowKey/params — editar params de UNA fila (modal)
router.patch('/:externalDbId/:tableName/:rowKey/params', tableDataController.updateRowParams);

export default router;
