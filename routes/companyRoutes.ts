import { Router } from 'express';
import * as companyController from '../controllers/companyController.js';
import * as companyRequiredParameterController from '../controllers/companyRequiredParameterController.js';
import * as companyAdvancedSettingsController from '../controllers/companyAdvancedSettingsController.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { companySchemas } from '../schemas/company.js';
import { companyRequiredParameterSchemas } from '../schemas/companyRequiredParameters.js';
import { companyAdvancedSettingsSaveSchema } from '../schemas/companyAdvancedSettings.js';
import {
  requireCompanyAdminOrPlatformCapability,
  requireAnyCompanyPermission,
  requireCompanyPermission,
  requirePlatformCapability,
  resolveCompanyPath,
} from '../middlewares/authorization.js';

const router = Router();

router.get(
  '/:id/advanced-settings',
  validateRequest(companySchemas.byId),
  requireCompanyPermission('company_settings', 'read', resolveCompanyPath),
  companyAdvancedSettingsController.get
);
router.put(
  '/:id/advanced-settings',
  validateRequest(companyAdvancedSettingsSaveSchema),
  requireCompanyPermission('company_settings', 'update', resolveCompanyPath),
  companyAdvancedSettingsController.save
);

router.get(
  '/required-parameters/companies',
  requirePlatformCapability('company_required_parameters:manage'),
  companyRequiredParameterController.listCompanies
);
router.get(
  '/:id/required-parameters',
  validateRequest(companyRequiredParameterSchemas.list),
  requireCompanyAdminOrPlatformCapability(
    'company_required_parameters:manage',
    resolveCompanyPath
  ),
  companyRequiredParameterController.list
);
router.put(
  '/:id/required-parameters/:tableName',
  validateRequest(companyRequiredParameterSchemas.save),
  requireCompanyAdminOrPlatformCapability(
    'company_required_parameters:manage',
    resolveCompanyPath
  ),
  companyRequiredParameterController.save
);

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
router.put(
  '/:id/profile',
  validateRequest(companySchemas.updateProfile),
  requireCompanyPermission('company_settings', 'update', resolveCompanyPath),
  companyController.updateCompanyProfile
);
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
