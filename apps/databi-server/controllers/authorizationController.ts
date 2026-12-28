import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { type authorizationSchemas } from '../schemas/authorization.js';
import {
  issueCompanyUserInvitation,
} from '../services/emailVerificationService.js';
import * as authorizationService from '../services/authorizationService.js';
import { companyAuthorizationFacade } from '../services/companyAuthorizationFacade.js';
import * as userService from '../services/userService.js';
import { isMailConfigured } from '../utils/mailer.js';
import { attachAuthzRevisionHeader } from '../utils/authzRevisionHeader.js';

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
  const response = await companyAuthorizationFacade.getEffectivePermissions({
    actorId: actorId(req, res),
    companyId: query.companyId,
    lang: res.locals?.lang,
  });
  await attachAuthzRevisionHeader(res, { companyId: query.companyId });
  res.json(response);
});

export const getCapabilities = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.capabilities>(req);
  const actor = actorId(req, res);
  const [capabilities, authzRevision] = await Promise.all([
    authorizationService.getAccountCapabilities(actor, query.companyId),
    attachAuthzRevisionHeader(res, { userId: actor, companyId: query.companyId }).catch(() => undefined),
  ]);
  res.json({
    ...capabilities,
    ...(authzRevision ? { authzRevision } : {}),
  });
});

export const getPolicy = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.companyId>(req);
  const actor = actorId(req, res);
  const policy = await authorizationService.getPolicyResponse(query.companyId, actor, res.locals?.lang);
  await attachAuthzRevisionHeader(res, { userId: actor, companyId: query.companyId });
  res.json(policy);
});

export const updatePolicy = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.updatePolicy>(req);
  const result = await authorizationService.updatePolicy(
    actorId(req, res),
    body.companyId,
    body.expectedRevision,
    body.grants,
    res.locals?.lang
  );
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.json(result);
});

export const restorePolicy = asyncHandler(async (req, res) => {
  noStore(res);
  const { params, body } = getValidated<typeof authorizationSchemas.restorePolicy>(req);
  const result = await authorizationService.restorePolicyRevision(
    actorId(req, res),
    body.companyId,
    params.revision,
    body.expectedRevision,
    res.locals?.lang
  );
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.json(result);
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
  const [roles, memberCounts] = await Promise.all([
    authorizationService.listCompanyRoles(query.companyId),
    authorizationService.getOrganizationRoleMemberCounts(query.companyId),
  ]);
  res.json(roles.map(role => ({ ...role, memberCount: memberCounts.get(role.key) ?? 0 })));
});

export const listDelegableCompanyPermissions = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.companyId>(req);
  res.json(await authorizationService.listDelegableCompanyPermissions(actorId(req, res), query.companyId, res.locals.lang));
});

export const createCompanyRole = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof authorizationSchemas.createCompanyRole>(req);
  const role = await authorizationService.createCompanyRole(
    actorId(req, res), body.companyId, body.name, body.permissions, res.locals.lang
  );
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.status(201).json(role);
});

export const updateCompanyRole = asyncHandler(async (req, res) => {
  const { params, body } = getValidated<typeof authorizationSchemas.updateCompanyRole>(req);
  await authorizationService.updateCompanyRole(
    actorId(req, res), body.companyId, params.roleKey, body.name, body.permissions, res.locals.lang
  );
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.status(204).send();
});

export const deleteCompanyRole = asyncHandler(async (req, res) => {
  const { params, query } = getValidated<typeof authorizationSchemas.deleteCompanyRole>(req);
  await authorizationService.deleteCompanyRole(actorId(req, res), query.companyId, params.roleKey, res.locals.lang);
  await attachAuthzRevisionHeader(res, { companyId: query.companyId });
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
      res.locals?.lang,
      id
    )
  );
});

export const setAssignment = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.assignment>(req);
  const assignment = await authorizationService.setCompanyAssignment(
    actorId(req, res),
    body.companyId,
    body.userId,
    body.roleKey,
    res.locals?.lang
  );
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.json(assignment);
});

export const assignUsers = asyncHandler(async (req, res) => {
  noStore(res);
  const { body } = getValidated<typeof authorizationSchemas.assignUsers>(req);
  const assignments = await authorizationService.assignCompanyUsers(
    actorId(req, res), body.companyId, body.userIds, body.roleKey, res.locals?.lang
  );
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.json(assignments);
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
  await attachAuthzRevisionHeader(res, { companyId: query.companyId });
  res.status(204).send();
});

export const listUsers = asyncHandler(async (req, res) => {
  noStore(res);
  const { query } = getValidated<typeof authorizationSchemas.users>(req);
  const actor = actorId(req, res);
  const scope = await authorizationService.resolveManagedUsersScope(
    actor,
    query.companyId,
    res.locals?.lang
  );
  let excludedUserIds: string[] | undefined;
  if (query.excludeCompanyId) {
    assertOrThrow(
      scope.visibleCompanyIds.includes(query.excludeCompanyId) ||
        (await authorizationService.canActorReachCompanyAction(
          actor,
          scope.organizationId,
          query.excludeCompanyId,
          'assign'
        )),
      403,
      getServerTexts(res.locals?.lang).ERR_COMPANY_ACCESS_DENIED
    );
    excludedUserIds = await authorizationService.getExcludedUserIdsForCompany(query.excludeCompanyId);
  }
  const result = await userService.listManagedUsers(
    query.search,
    query.page,
    query.limit,
    query.status,
    scope,
    excludedUserIds
  );
  const memberships = query.page !== undefined || query.limit !== undefined
    ? await authorizationService.listManagedUserMemberships(
        result.data.map(user => String(user._id)),
        scope.visibleCompanyIds
      )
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
  const { params, query } = getValidated<typeof authorizationSchemas.managedUser>(req);
  res.json(await authorizationService.listUserMembershipOptions(
    actorId(req, res), params.userId, res.locals?.lang, query.companyId
  ));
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
  await attachAuthzRevisionHeader(res, { companyId: body.companyId });
  res.status(202).json(invitation);
});

export const revokeInvitation = asyncHandler(async (req, res) => {
  noStore(res);
  const { params, query } = getValidated<typeof authorizationSchemas.revokeInvitation>(req);
  const actor = actorId(req, res);
  await authorizationService.revokeCompanyInvitation(
    actor,
    params.invitationId,
    res.locals?.lang,
    query.companyId
  );
  await attachAuthzRevisionHeader(res, { userId: actor, companyId: query.companyId });
  res.status(204).send();
});

export const deleteUser = asyncHandler(async (req, res) => {
  noStore(res);
  const { params, query } = getValidated<typeof authorizationSchemas.managedUser>(req);
  const actor = actorId(req, res);
  await authorizationService.deleteManagedUser(
    actor,
    params.userId,
    res.locals?.lang,
    query.companyId
  );
  await attachAuthzRevisionHeader(res, { userId: actor, companyId: query.companyId });
  res.status(204).send();
});

