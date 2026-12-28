import express, { Router } from 'express';
import * as virtualParamController from '../controllers/virtualParamController.js';
import { heavyLimiter } from '../middlewares/rateLimiters.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { virtualParamSchemas } from '../schemas/virtualParam.js';
import {
  requireAllCompanyPermissions,
  requireCompanyPermission,
  resolveVirtualParamCompany,
  resolveVirtualParamListCompany,
} from '../middlewares/authorization.js';

const router = Router();

// POST /virtual-params — crear un VirtualParam
router.post('/', validateRequest(virtualParamSchemas.create), requireCompanyPermission('virtual_parameter', 'create', resolveVirtualParamCompany), virtualParamController.createParam);

// GET /virtual-params?externalDbId=...&tableName=... — listar con filtros
router.get('/', validateRequest(virtualParamSchemas.list), requireCompanyPermission('virtual_parameter', 'read', resolveVirtualParamListCompany), virtualParamController.listParams);

// GET /virtual-params/:id — obtener uno
router.get('/:id', validateRequest(virtualParamSchemas.byId), requireCompanyPermission('virtual_parameter', 'read', resolveVirtualParamCompany), virtualParamController.getParam);

// PUT /virtual-params/:id — actualizar
router.put('/:id', validateRequest(virtualParamSchemas.update), requireCompanyPermission('virtual_parameter', 'update', resolveVirtualParamCompany), virtualParamController.updateParam);
router.post('/:id/rename-category', validateRequest(virtualParamSchemas.renameCategory), requireCompanyPermission('virtual_parameter', 'update', resolveVirtualParamCompany), virtualParamController.renameCategory);

// DELETE /virtual-params/:id — eliminar (transaccional)
router.delete('/:id', validateRequest(virtualParamSchemas.byId), requireCompanyPermission('virtual_parameter', 'delete', resolveVirtualParamCompany), virtualParamController.deleteParam);

// POST /virtual-params/:id/upload — subir Excel (raw buffer) para poblar el parámetro
router.post(
  '/:id/upload',
  validateRequest(virtualParamSchemas.upload),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'update' },
      { resource: 'virtual_parameter', action: 'update' },
    ],
    resolveVirtualParamCompany
  ),
  heavyLimiter,
  express.raw({ type: 'application/octet-stream', limit: '50mb' }),
  virtualParamController.uploadParam
);

// POST /virtual-params/upload-all/:externalDbId/:tableName — subir Excel multi-parámetro
router.post(
  '/upload-all/:externalDbId/:tableName',
  validateRequest(virtualParamSchemas.uploadAll),
  requireAllCompanyPermissions(
    [
      { resource: 'data_viewer', action: 'update' },
      { resource: 'virtual_parameter', action: 'update' },
    ],
    resolveVirtualParamCompany
  ),
  heavyLimiter,
  express.raw({ type: 'application/octet-stream', limit: '50mb' }),
  virtualParamController.uploadAllParams
);

export default router;
