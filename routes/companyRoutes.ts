import { Router } from 'express';
import * as companyController from '../controllers/companyController.ts';

const router = Router();

// CRUD principal
router.get('/:id', companyController.getCompanyById);
router.post('/', companyController.createCompany);
router.put('/:id', companyController.updateCompany);
router.delete('/:id', companyController.deleteCompany);

// Operaciones con negocios dentro de la compañía
router.post('/:companyId/businesses', companyController.addBusinessToCompany);
router.delete('/:companyId/businesses/:businessId', companyController.removeBusinessFromCompany);
router.get('/:companyId/external-dbs', companyController.getExternalDbsForCompany);

export default router;
