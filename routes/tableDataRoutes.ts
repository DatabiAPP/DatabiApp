import { Router } from 'express';
import * as tableDataController from '../controllers/tableDataController.js';
import { externalDbParamGuard } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { tableDataSchemas } from '../schemas/tableData.js';

const router = Router();

// Todas las rutas llevan :externalDbId: la conexión debe pertenecer al usuario.
router.param('externalDbId', externalDbParamGuard);

// GET /table-data/:externalDbId/:tableName?page=1&limit=20&sortBy=field&sortOrder=asc&search=query
router.get(
  '/:externalDbId/:tableName',
  validateRequest(tableDataSchemas.list),
  tableDataController.getTableData
);

// GET /table-data/:externalDbId/:tableName/schema
router.get(
  '/:externalDbId/:tableName/schema',
  validateRequest(tableDataSchemas.table),
  tableDataController.getTableSchema
);

// GET /table-data/:externalDbId/:tableName/columns
router.get(
  '/:externalDbId/:tableName/columns',
  validateRequest(tableDataSchemas.table),
  tableDataController.getTableColumns
);

// GET /table-data/:externalDbId/:tableName/parameter-template
router.get(
  '/:externalDbId/:tableName/parameter-template',
  validateRequest(tableDataSchemas.parameterTemplate),
  tableDataController.getParameterTableTemplate
);

// GET /table-data/:externalDbId/:tableName/full-schema
router.get(
  '/:externalDbId/:tableName/full-schema',
  validateRequest(tableDataSchemas.table),
  tableDataController.getTableFullSchema
);

// GET /table-data/:externalDbId/:tableName/all-params-template
router.get(
  '/:externalDbId/:tableName/all-params-template',
  validateRequest(tableDataSchemas.table),
  tableDataController.getAllParamsTemplate
);

// GET /table-data/:externalDbId/:tableName/:paramName/missing-count
router.get(
  '/:externalDbId/:tableName/:paramName/missing-count',
  validateRequest(tableDataSchemas.missingCount),
  tableDataController.getMissingCount
);

// GET /table-data/:externalDbId/:tableName/:paramName/suggestions
router.get(
  '/:externalDbId/:tableName/:paramName/suggestions',
  validateRequest(tableDataSchemas.paramSuggestions),
  tableDataController.getParamSuggestions
);

// PATCH /table-data/:externalDbId/:tableName/:rowKey/params — editar params de UNA fila (modal)
router.patch(
  '/:externalDbId/:tableName/:rowKey/params',
  validateRequest(tableDataSchemas.updateRow),
  tableDataController.updateRowParams
);

export default router;
