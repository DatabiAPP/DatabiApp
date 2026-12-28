import { Router } from 'express';
import * as controller from '../controllers/userViewPreferenceController.js';
import {
  requireAnyCompanyPermission,
  resolveViewPreferenceCompany,
} from '../middlewares/authorization.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { viewPreferenceSchemas } from '../schemas/viewPreference.js';

const router = Router();

const authorizePreferenceScope = requireAnyCompanyPermission(
  [
    { resource: 'report', action: 'read' },
    { resource: 'data_viewer', action: 'read' },
  ],
  resolveViewPreferenceCompany
);

router.get(
  '/:viewType/:externalDbId/:viewKey',
  validateRequest(viewPreferenceSchemas.byView),
  authorizePreferenceScope,
  controller.getPreference
);
router.put(
  '/:viewType/:externalDbId/:viewKey',
  validateRequest(viewPreferenceSchemas.update),
  authorizePreferenceScope,
  controller.updatePreference
);
router.delete(
  '/:viewType/:externalDbId/:viewKey',
  validateRequest(viewPreferenceSchemas.byView),
  authorizePreferenceScope,
  controller.deletePreference
);

export default router;
