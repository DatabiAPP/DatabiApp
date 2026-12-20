import { Router } from 'express';
import * as countryController from '../controllers/countryController.js';

const router = Router();

router.get('/', countryController.listCountries);

export default router;
