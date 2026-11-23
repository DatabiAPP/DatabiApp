import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type authorizationSchemas } from '../schemas/authorization.js';
import { issueVerificationEmail } from '../services/emailVerificationService.js';
import * as authorizationService from '../services/authorizationService.js';
import * as userService from '../services/userService.js';
import { isMailConfigured } from '../utils/mailer.js';

function actorId(req: Request, res: Response) {
  const id = req.authSession?.user.id;
  assertOrThrow(id, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
  return id;
}

function noStore(res: Response) {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
}

export const getCompanyPermissions = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.companyId>(req);
  res.json(
    await authorizationService.getEffectivePermissions(
      actorId(req, res),
      query.companyId,
      res.locals?.lang
    )
  );
});

export const getPlatformCapabilities = asyncHandler(async (req, res) => {
  noStore(res);
  res.json({
    capabilities: await authorizationService.getPlatformCapabilities(actorId(req, res)),
  });
});

export const getPolicy = asyncHandler(async (req, res) => {
  noStore(res);
  await authorizationService.requirePlatformCapability(
    actorId(req, res),
    'policy:manage',
    res.locals?.lang
  );
  res.json(await authorizationService.getPolicyResponse());
});

export const updatePolicy = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.updatePolicy>(req);
  await authorizationService.requirePlatformCapability(
    actorId(req, res),
    'policy:manage',
    res.locals?.lang
  );
  res.json(
    await authorizationService.updatePolicy(
      actorId(req, res),
      body.expectedRevision,
      body.grants,
      res.locals?.lang
    )
  );
});

export const restorePolicy = asyncHandler(async (req, res) => {
  noStore(res);
  const { params, body } = getValidated<typeof authorizationSchemas.restorePolicy>(req);
  await authorizationService.requirePlatformCapability(
    actorId(req, res),
    'policy:manage',
    res.locals?.lang
  );
  res.json(
    await authorizationService.restorePolicyRevision(
      actorId(req, res),
      params.revision,
      body.expectedRevision,
      res.locals?.lang
    )
  );
});

export const listRoles = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.assignments>(req);
  const id = actorId(req, res);
  await authorizationService.requirePlatformCapability(id, 'users:manage', res.locals?.lang);
  await authorizationService.requireCompanyPermission(
    id,
    query.companyId,
    'company_membership',
    'assign',
    res.locals?.lang
  );
  const policy = await authorizationService.getPolicyResponse();
  res.json(policy.roles);
});

export const listAssignments = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.assignments>(req);
  const id = actorId(req, res);
  await authorizationService.requirePlatformCapability(id, 'users:manage', res.locals?.lang);
  await authorizationService.requireCompanyPermission(
    id,
    query.companyId,
    'company_membership',
    'assign',
    res.locals?.lang
  );
  res.json(await authorizationService.listCompanyAssignments(query.companyId, res.locals?.lang));
});

export const setAssignment = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.assignment>(req);
  res.json(
    await authorizationService.setCompanyAssignment(
      actorId(req, res),
      body.companyId,
      body.userId,
      body.roleKey,
      res.locals?.lang
    )
  );
});

export const removeAssignment = asyncHandler(async (req, res) => {
  noStore(res);
  const { params, query } = getValidated<typeof authorizationSchemas.removeAssignment>(req);
  await authorizationService.removeCompanyAssignment(
    actorId(req, res),
    query.companyId,
    params.userId,
    res.locals?.lang
  );
  res.status(204).send();
});

export const listUsers = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.users>(req);
  const search = query.search;
  const users = await userService.listManagedUsers(search);
  res.json(
    users.map(user => ({
      id: String(user._id),
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified !== false,
    }))
  );
});

export const createUser = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.createUser>(req);
  const t = getServerTexts(res.locals?.lang);
  const requireVerification = process.env.ADMIN_USER_EMAIL_VERIFICATION_REQUIRED === 'true';
  if (requireVerification) assertOrThrow(isMailConfigured(), 503, t.AUTH_MAIL_UNAVAILABLE);
  const user = await userService.createUnassignedUser(
    body.email,
    body.name,
    body.password,
    { emailVerified: !requireVerification }
  );
  if (requireVerification) await issueVerificationEmail(String(user._id));
  res.status(201).json({
    id: String(user._id),
    email: user.email,
    name: user.name,
    emailVerified: user.emailVerified === true,
  });
});

