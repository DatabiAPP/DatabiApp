import { Router } from 'express';
import * as companyController from '../controllers/companyController.js';
import { companyParamGuard } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { companySchemas } from '../schemas/company.js';
import {
  requireAnyCompanyPermission,
  requireCompanyPermission,
  requirePlatformCapability,
  resolveCompanyPath,
} from '../middlewares/authorization.js';

const router = Router();

// Cualquier ruta con :id o :companyId exige que la empresa pertenezca al usuario.
router.param('id', companyParamGuard);
router.param('companyId', companyParamGuard);

// CRUD principal
router.post('/by-ids', validateRequest(companySchemas.byIds), companyController.getCompaniesByIds);
router.get(
  '/:id',
  validateRequest(companySchemas.byId),
  requireCompanyPermission('company_settings', 'read', resolveCompanyPath),
  companyController.getCompanyById
);
router.post('/', requirePlatformCapability('companies:create'), validateRequest(companySchemas.create), companyController.createCompany);
router.put('/:id', validateRequest(companySchemas.update), requireCompanyPermission('company_settings', 'update', resolveCompanyPath), companyController.updateCompany);
router.delete('/:id', validateRequest(companySchemas.byId), requireCompanyPermission('company_settings', 'delete', resolveCompanyPath), companyController.deleteCompany);

// Operaciones con negocios dentro de la compañía
router.post('/:companyId/businesses', validateRequest(companySchemas.addBusiness), requireCompanyPermission('company_settings', 'manage', resolveCompanyPath), companyController.addBusinessToCompany);
router.delete('/:companyId/businesses/:businessId', validateRequest(companySchemas.removeBusiness), requireCompanyPermission('company_settings', 'manage', resolveCompanyPath), companyController.removeBusinessFromCompany);
router.get(
  '/:companyId/businesses',
  validateRequest(companySchemas.byCompanyId),
  requireCompanyPermission('company_settings', 'read', resolveCompanyPath),
  companyController.getBusinessesForCompany
);
router.get(
  '/:companyId/external-dbs',
  validateRequest(companySchemas.byCompanyId),
  requireAnyCompanyPermission(
    [
      { resource: 'report', action: 'read' },
      { resource: 'data_viewer', action: 'read' },
    ],
    resolveCompanyPath
  ),
  companyController.getExternalDbsForCompany
);

export default router;
