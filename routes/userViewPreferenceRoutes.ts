import { Router } from 'express';
import * as controller from '../controllers/userViewPreferenceController.js';
import { externalDbParamGuard } from '../middlewares/authorize.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { viewPreferenceSchemas } from '../schemas/viewPreference.js';

const router = Router();

router.param('externalDbId', externalDbParamGuard);
router.get(
  '/:viewType/:externalDbId/:viewKey',
  validateRequest(viewPreferenceSchemas.byView),
  controller.getPreference
);
router.put(
  '/:viewType/:externalDbId/:viewKey',
  validateRequest(viewPreferenceSchemas.update),
  controller.updatePreference
);
router.delete(
  '/:viewType/:externalDbId/:viewKey',
  validateRequest(viewPreferenceSchemas.byView),
  controller.deletePreference
);

export default router;
