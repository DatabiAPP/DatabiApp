import { Router } from 'express';
import * as tableDataController from '../controllers/tableDataController.js';
import { exportLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { tableDataSchemas } from '../schemas/tableData.js';
import {
  requireAllCompanyPermissions,
  requireCompanyPermission,
  resolveExternalDbCompany,
} from '../middlewares/authorization.js';

const router = Router();

router.post(
  '/:externalDbId/:tableName/:rowKey/consulted',
  validateRequest(tableDataSchemas.recordRead),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.recordRowRead
);

// GET /table-data/:externalDbId/:tableName?page=1&limit=20&sortBy=field&sortOrder=asc&search=query
router.get(
  '/:externalDbId/:tableName',
  validateRequest(tableDataSchemas.list),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.getTableData
);

// GET /table-data/:externalDbId/:tableName/schema
router.get(
  '/:externalDbId/:tableName/schema',
  validateRequest(tableDataSchemas.table),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.getTableSchema
);

// GET /table-data/:externalDbId/:tableName/columns
router.get(
  '/:externalDbId/:tableName/columns',
  validateRequest(tableDataSchemas.table),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.getTableColumns
);

// GET /table-data/:externalDbId/:tableName/parameter-template
router.get(
  '/:externalDbId/:tableName/parameter-template',
  exportLimiter,
  validateRequest(tableDataSchemas.parameterTemplate),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'download' },
      { resource: 'data_viewer', action: 'read' },
      { resource: 'virtual_parameter', action: 'read' },
    ],
    resolveExternalDbCompany
  ),
  tableDataController.getParameterTableTemplate
);

// GET /table-data/:externalDbId/:tableName/full-schema
router.get(
  '/:externalDbId/:tableName/full-schema',
  validateRequest(tableDataSchemas.table),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.getTableFullSchema
);

// GET /table-data/:externalDbId/:tableName/all-params-template
router.get(
  '/:externalDbId/:tableName/all-params-template',
  exportLimiter,
  validateRequest(tableDataSchemas.table),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'download' },
      { resource: 'data_viewer', action: 'read' },
      { resource: 'virtual_parameter', action: 'read' },
    ],
    resolveExternalDbCompany
  ),
  tableDataController.getAllParamsTemplate
);

// GET /table-data/:externalDbId/:tableName/:paramName/missing-count
router.get(
  '/:externalDbId/:tableName/:paramName/missing-count',
  validateRequest(tableDataSchemas.missingCount),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.getMissingCount
);

// GET /table-data/:externalDbId/:tableName/:paramName/suggestions
router.get(
  '/:externalDbId/:tableName/:paramName/suggestions',
  validateRequest(tableDataSchemas.paramSuggestions),
  requireCompanyPermission('data_viewer', 'read', resolveExternalDbCompany),
  tableDataController.getParamSuggestions
);

// PATCH /table-data/:externalDbId/:tableName/:rowKey/params — editar params de UNA fila (modal)
router.patch(
  '/:externalDbId/:tableName/:rowKey/params',
  validateRequest(tableDataSchemas.updateRow),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'update' },
      { resource: 'virtual_parameter', action: 'update' },
    ],
    resolveExternalDbCompany
  ),
  tableDataController.updateRowParams
);

router.patch(
  '/:externalDbId/:tableName/:rowKey/virtual-params/:parameterId',
  validateRequest(tableDataSchemas.updateParameterCell),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'update' },
      { resource: 'virtual_parameter', action: 'update' },
    ],
    resolveExternalDbCompany
  ),
  tableDataController.updateParameterCell
);

router.post(
  '/:externalDbId/:tableName/virtual-params/:parameterId/bulk',
  validateRequest(tableDataSchemas.updateParameterBatch),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'update' },
      { resource: 'virtual_parameter', action: 'update' },
    ],
    resolveExternalDbCompany
  ),
  tableDataController.updateParameterBatch
);

export default router;
