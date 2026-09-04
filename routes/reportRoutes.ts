import { Router } from 'express';
import * as reportController from '../controllers/reportController.js';

const router = Router();

router.get('/invoices', reportController.getInvoiceReport);

export default router;
