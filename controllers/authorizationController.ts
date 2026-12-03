import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type authorizationSchemas } from '../schemas/authorization.js';
import {
  issueCompanyUserInvitation,
  issueVerificationEmail,
} from '../services/emailVerificationService.js';
import * as authorizationService from '../services/authorizationService.js';
import { companyAuthorizationFacade } from '../services/companyAuthorizationFacade.js';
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
    await companyAuthorizationFacade.getEffectivePermissions({
      actorId: actorId(req, res),
      companyId: query.companyId,
      lang: res.locals?.lang,
    })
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
  const { query } = getValidated<typeof authorizationSchemas.companyId>(req);
  await authorizationService.requirePlatformCapability(
    actorId(req, res),
    'policy:manage',
    res.locals?.lang
  );
  res.json(await authorizationService.getPolicyResponse(query.companyId));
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
      body.companyId,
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
      body.companyId,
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
  await companyAuthorizationFacade.authorize({
    actorId: id,
    target: { kind: 'company', companyId: query.companyId },
    requirement: {
      kind: 'one',
      permission: { resource: 'company_membership', action: 'read' },
    },
    lang: res.locals?.lang,
  });
  res.json(await authorizationService.listCompanyRoles(query.companyId));
});

export const listDelegableCompanyPermissions = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.companyId>(req);
  res.json(await authorizationService.listDelegableCompanyPermissions(actorId(req, res), query.companyId, res.locals.lang));
});

export const createCompanyRole = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof authorizationSchemas.createCompanyRole>(req);
  res.status(201).json(await authorizationService.createCompanyRole(
    actorId(req, res), body.companyId, body.name, body.permissions, res.locals.lang
  ));
});

export const updateCompanyRole = asyncHandler(async (req, res) => {
  const { params, body } = getValidated<typeof authorizationSchemas.updateCompanyRole>(req);
  await authorizationService.updateCompanyRole(
    actorId(req, res), body.companyId, params.roleKey, body.name, body.permissions, res.locals.lang
  );
  res.status(204).send();
});

export const deleteCompanyRole = asyncHandler(async (req, res) => {
  const { params, query } = getValidated<typeof authorizationSchemas.deleteCompanyRole>(req);
  await authorizationService.deleteCompanyRole(actorId(req, res), query.companyId, params.roleKey, res.locals.lang);
  res.status(204).send();
});

export const listAssignments = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.assignments>(req);
  const id = actorId(req, res);
  const authorizedCompany = await companyAuthorizationFacade.authorize({
    actorId: id,
    target: { kind: 'company', companyId: query.companyId },
    requirement: {
      kind: 'one',
      permission: { resource: 'company_membership', action: 'read' },
    },
    lang: res.locals?.lang,
  });
  res.json(
    await authorizationService.listCompanyAssignments(
      authorizedCompany.companyId,
      res.locals?.lang
    )
  );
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

export const assignUsers = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.assignUsers>(req);
  res.json(
    await authorizationService.assignCompanyUsers(
      actorId(req, res), body.companyId, body.userIds, body.roleKey, res.locals?.lang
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
  const result = await userService.listManagedUsers(
    query.search, query.page, query.limit
  );
  const memberships = query.page !== undefined || query.limit !== undefined
    ? await authorizationService.listManagedUserMemberships(result.data.map(user => String(user._id)))
    : null;
  const data = result.data.map(user => ({
    id: String(user._id),
    name: user.name,
    email: user.email,
    emailVerified: user.emailVerified !== false,
    ...(memberships ? { memberships: memberships.get(String(user._id)) ?? [] } : {}),
  }));

  if (query.page === undefined && query.limit === undefined) {
    res.json(data);
    return;
  }

  res.json({ data, pagination: result.pagination });
});

export const listUserMembershipOptions = asyncHandler(async (req, res) => {
  noStore(res);
  const { params } = getValidated<typeof authorizationSchemas.managedUser>(req);
  res.json(await authorizationService.listUserMembershipOptions(
    actorId(req, res), params.userId, res.locals?.lang
  ));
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
  if (requireVerification) await issueVerificationEmail(String(user._id), res.locals?.lang);
  res.status(201).json({
    id: String(user._id),
    email: user.email,
    name: user.name,
    emailVerified: user.emailVerified === true,
  });
});

export const createCompanyUser = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.createCompanyUser>(req);
  const t = getServerTexts(res.locals?.lang);
  const requireVerification = process.env.ADMIN_USER_EMAIL_VERIFICATION_REQUIRED === 'true';
  assertOrThrow(requireVerification, 503, t.AUTH_ADMIN_INVITATION_REQUIRES_VERIFICATION);
  assertOrThrow(isMailConfigured(), 503, t.AUTH_MAIL_UNAVAILABLE);
  const invitation = await issueCompanyUserInvitation({
    actorId: actorId(req, res),
    companyId: body.companyId,
    email: body.email,
    name: body.name,
    roleKey: body.roleKey,
    lang: res.locals?.lang,
  });
  res.status(202).json(invitation);
});

export const deleteUser = asyncHandler(async (req, res) => {
  noStore(res);
  const { params } = getValidated<typeof authorizationSchemas.managedUser>(req);
  await authorizationService.deleteManagedUser(
    actorId(req, res),
    params.userId,
    res.locals?.lang
  );
  res.status(204).send();
});

