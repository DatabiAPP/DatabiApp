import { Router } from 'express';
import * as companyController from '../controllers/companyController.js';
import { companyParamGuard } from '../middlewares/authorize.js';

const router = Router();

// Cualquier ruta con :id o :companyId exige que la empresa pertenezca al usuario.
router.param('id', companyParamGuard);
router.param('companyId', companyParamGuard);

// CRUD principal
router.post('/by-ids', companyController.getCompaniesByIds);
router.get('/:id', companyController.getCompanyById);
router.post('/', companyController.createCompany);
router.put('/:id', companyController.updateCompany);
router.delete('/:id', companyController.deleteCompany);

// Operaciones con negocios dentro de la compañía
router.post('/:companyId/businesses', companyController.addBusinessToCompany);
router.delete('/:companyId/businesses/:businessId', companyController.removeBusinessFromCompany);
router.get('/:companyId/businesses', companyController.getBusinessesForCompany);
router.get('/:companyId/external-dbs', companyController.getExternalDbsForCompany);

export default router;
