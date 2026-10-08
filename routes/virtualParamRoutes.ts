import express, { Router } from 'express';
import * as virtualParamController from '../controllers/virtualParamController.js';
import { externalDbParamGuard, virtualParamParamGuard } from '../middlewares/authorize.js';
import { heavyLimiter } from '../middlewares/rateLimiters.js';

const router = Router();

router.param('id', virtualParamParamGuard);
router.param('externalDbId', externalDbParamGuard);

// POST /virtual-params — crear un VirtualParam
router.post('/', virtualParamController.createParam);

// GET /virtual-params?externalDbId=...&tableName=... — listar con filtros
router.get('/', virtualParamController.listParams);

// GET /virtual-params/:id — obtener uno
router.get('/:id', virtualParamController.getParam);

// PUT /virtual-params/:id — actualizar
router.put('/:id', virtualParamController.updateParam);

// DELETE /virtual-params/:id — eliminar (transaccional)
router.delete('/:id', virtualParamController.deleteParam);

// POST /virtual-params/:id/upload — subir Excel (raw buffer) para poblar el parámetro
router.post(
  '/:id/upload',
  heavyLimiter,
  express.raw({ type: 'application/octet-stream', limit: '50mb' }),
  virtualParamController.uploadParam
);

// POST /virtual-params/upload-all/:externalDbId/:tableName — subir Excel multi-parámetro
router.post(
  '/upload-all/:externalDbId/:tableName',
  heavyLimiter,
  express.raw({ type: 'application/octet-stream', limit: '50mb' }),
  virtualParamController.uploadAllParams
);

export default router;
