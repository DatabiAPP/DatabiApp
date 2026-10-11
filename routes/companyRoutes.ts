import { Router } from 'express';
import * as companyController from '../controllers/companyController.js';
import { companyParamGuard } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { companySchemas } from '../schemas/company.js';

const router = Router();

// Cualquier ruta con :id o :companyId exige que la empresa pertenezca al usuario.
router.param('id', companyParamGuard);
router.param('companyId', companyParamGuard);

// CRUD principal
router.post('/by-ids', validateRequest(companySchemas.byIds), companyController.getCompaniesByIds);
router.get('/:id', validateRequest(companySchemas.byId), companyController.getCompanyById);
router.post('/', validateRequest(companySchemas.create), companyController.createCompany);
router.put('/:id', validateRequest(companySchemas.update), companyController.updateCompany);
router.delete('/:id', validateRequest(companySchemas.byId), companyController.deleteCompany);

// Operaciones con negocios dentro de la compañía
router.post('/:companyId/businesses', validateRequest(companySchemas.addBusiness), companyController.addBusinessToCompany);
router.delete('/:companyId/businesses/:businessId', validateRequest(companySchemas.removeBusiness), companyController.removeBusinessFromCompany);
router.get('/:companyId/businesses', validateRequest(companySchemas.byCompanyId), companyController.getBusinessesForCompany);
router.get('/:companyId/external-dbs', validateRequest(companySchemas.byCompanyId), companyController.getExternalDbsForCompany);

export default router;
