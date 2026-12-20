import { Router } from 'express';
import * as controller from '../controllers/authorizationController.js';
import { requireAuth } from '../middlewares/requireAuth.js';
import { requirePlatformCapability } from '../middlewares/authorization.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { authorizationSchemas } from '../schemas/authorization.js';

const router = Router();

router.use(requireAuth);
router.get('/platform-capabilities', controller.getPlatformCapabilities);
router.get('/permissions', validateRequest(authorizationSchemas.companyId), controller.getCompanyPermissions);

router.get(
  '/policy',
  requirePlatformCapability('memberships:manage:any_company'),
  validateRequest(authorizationSchemas.companyId),
  controller.getPolicy
);
router.put(
  '/policy',
  requirePlatformCapability('memberships:manage:any_company'),
  validateRequest(authorizationSchemas.updatePolicy),
  controller.updatePolicy
);
router.post(
  '/policy/:revision/restore',
  requirePlatformCapability('memberships:manage:any_company'),
  validateRequest(authorizationSchemas.restorePolicy),
  controller.restorePolicy
);

router.get(
  '/roles',
  validateRequest(authorizationSchemas.assignments),
  controller.listRoles
);
router.get('/roles/delegable', validateRequest(authorizationSchemas.companyId), controller.listDelegableCompanyPermissions);
router.post('/roles', validateRequest(authorizationSchemas.createCompanyRole), controller.createCompanyRole);
router.put('/roles/:roleKey', validateRequest(authorizationSchemas.updateCompanyRole), controller.updateCompanyRole);
router.delete('/roles/:roleKey', validateRequest(authorizationSchemas.deleteCompanyRole), controller.deleteCompanyRole);
router.get(
  '/assignments',
  validateRequest(authorizationSchemas.assignments),
  controller.listAssignments
);
router.put('/assignments', validateRequest(authorizationSchemas.assignment), controller.setAssignment);
router.post('/assignments', validateRequest(authorizationSchemas.assignUsers), controller.assignUsers);
router.delete(
  '/assignments/:userId',
  validateRequest(authorizationSchemas.removeAssignment),
  controller.removeAssignment
);

router.get(
  '/users',
  requirePlatformCapability('users:manage'),
  validateRequest(authorizationSchemas.users),
  controller.listUsers
);
router.get(
  '/users/:userId/memberships',
  requirePlatformCapability('users:manage'),
  validateRequest(authorizationSchemas.managedUser),
  controller.listUserMembershipOptions
);
router.post(
  '/users',
  requirePlatformCapability('users:manage'),
  validateRequest(authorizationSchemas.createUser),
  controller.createUser
);
router.post(
  '/company-users',
  requirePlatformCapability('users:manage'),
  validateRequest(authorizationSchemas.createCompanyUser),
  controller.createCompanyUser
);
router.delete(
  '/users/:userId',
  requirePlatformCapability('users:manage'),
  validateRequest(authorizationSchemas.managedUser),
  controller.deleteUser
);

export default router;
