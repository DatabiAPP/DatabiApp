import { type Request, type Response, type NextFunction } from 'express';
import {
  AUTHORIZATION_CATALOG,
  requirePlatformCapability as checkPlatformCapability,
} from '../services/authorizationService.js';
import {
  companyAuthorizationFacade,
  type CompanyAuthorizationReference,
  type CompanyAuthorizationTarget,
} from '../services/companyAuthorizationFacade.js';
import { getServerTexts } from '../i18n/index.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getValidated } from './validateRequest.js';
import type { virtualParamSchemas } from '../schemas/virtualParam.js';
import type { PlatformCapability } from '../models/authorizationModels.js';
import { authorizeCompanyAdminOrPlatformCapability } from '../services/companyRequiredParameterService.js';

type AuthorizationResource = keyof typeof AUTHORIZATION_CATALOG;
type AuthorizationAction = (typeof AUTHORIZATION_CATALOG)[AuthorizationResource][number];
type CompanyPermission = {
  [Resource in AuthorizationResource]: {
    resource: Resource;
    action: (typeof AUTHORIZATION_CATALOG)[Resource][number];
  };
}[AuthorizationResource];
type NonEmptyPermissions = readonly [CompanyPermission, ...CompanyPermission[]];
export type AuthorizationTargetResolver = (
  req: Request
) => Promise<CompanyAuthorizationTarget | null>;

async function authorizeCompanyRequest(
  req: Request,
  res: Response,
  target: CompanyAuthorizationTarget,
  requirement: Parameters<typeof companyAuthorizationFacade.authorize>[0]['requirement'],
  actorId: string
) {
  return companyAuthorizationFacade.authorize({
    actorId,
    target,
    requirement,
    lang: res.locals?.lang,
  });
}

const value = (input: unknown) =>
  typeof input === 'string' && input.length > 0 ? input : undefined;

function ownedResourcesTarget(
  references: CompanyAuthorizationReference[],
  requestedCompanyId?: string
): CompanyAuthorizationTarget | null {
  const [first, ...rest] = references;
  if (!first) return requestedCompanyId ? { kind: 'company', companyId: requestedCompanyId } : null;
  return {
    kind: 'ownedResources',
    references: [first, ...rest],
    ...(requestedCompanyId ? { requestedCompanyId } : {}),
  };
}

function requestedCompanyId(req: Request) {
  const companyIds = [
    value(req.params.companyId),
    value(req.body?.companyId),
    value(req.query.companyId),
  ].filter((companyId): companyId is string => companyId !== undefined);
  const [companyId, ...otherCompanyIds] = companyIds;
  assertOrThrow(
    otherCompanyIds.every(otherCompanyId => otherCompanyId === companyId),
    403,
    getServerTexts(req.res?.locals?.lang).ERR_COMPANY_ACCESS_DENIED
  );
  return companyId;
}

function nonEmptyPermissions(
  permissions: CompanyPermission[],
  lang?: string
): NonEmptyPermissions {
  const [first, ...rest] = permissions;
  assertOrThrow(first, 400, getServerTexts(lang).AUTHORIZATION_INVALID_INPUT);
  return [first, ...rest];
}

export const resolveCompanyPath: AuthorizationTargetResolver = async req => {
  const suppliedCompanyId = requestedCompanyId(req);
  const companyId = value(req.params.companyId) ?? value(req.params.id) ?? suppliedCompanyId;
  assertOrThrow(
    !companyId || !suppliedCompanyId || companyId === suppliedCompanyId,
    403,
    getServerTexts(req.res?.locals?.lang).ERR_COMPANY_ACCESS_DENIED
  );
  return companyId ? { kind: 'company', companyId } : null;
};

export const resolveExternalDbCompany: AuthorizationTargetResolver = async req => {
  const externalDbIds = [
    value(req.params.externalDbId),
    req.baseUrl.endsWith('/external-dbs') ? value(req.params.id) : undefined,
    value(req.body?.externalDbId),
    value(req.query.externalDbId),
  ].filter((id): id is string => id !== undefined);
  const references = externalDbIds.map(id => ({ kind: 'externalDb' as const, id }));
  return ownedResourcesTarget(references, requestedCompanyId(req));
};

export const resolveVirtualParamCompany: AuthorizationTargetResolver = async req => {
  const paramId = value(req.params.id);
  const externalDbId =
    value(req.params.externalDbId) ??
    value(req.body?.externalDbId) ??
    value(req.query.externalDbId);
  const references: CompanyAuthorizationReference[] = [];
  if (paramId) references.push({ kind: 'virtualParameter', id: paramId });
  if (externalDbId) references.push({ kind: 'externalDb', id: externalDbId });
  const externalDbIds = value(req.query.externalDbIds)
    ?.split(',')
    .map(id => id.trim())
    .filter(Boolean);
  for (const id of externalDbIds ?? []) {
    references.push({ kind: 'externalDb', id });
  }
  return ownedResourcesTarget(references, requestedCompanyId(req));
};

export const resolveVirtualParamListCompany: AuthorizationTargetResolver = async req => {
  const { query } = getValidated<typeof virtualParamSchemas.list>(req);
  const sourceIds = [query.externalDbId, ...(query.externalDbIds ?? [])].filter(
    (id): id is string => id !== undefined
  );
  const uniqueIds = [...new Set(sourceIds.map(id => id.toLowerCase()))];
  if (uniqueIds.length === 0) return resolveExternalDbCompany(req);

  const references = uniqueIds.map(id => ({ kind: 'externalDb' as const, id }));
  return ownedResourcesTarget(references, requestedCompanyId(req));
};

export const resolveReportTemplateCompany: AuthorizationTargetResolver = async req => {
  const references: CompanyAuthorizationReference[] = [];
  const snapshotIds = [
    value(req.params.snapshotId),
    req.path.match(/^\/snapshots\/[^/]+(?:\/download)?$/) ? value(req.params.id) : undefined,
    ...(Array.isArray(req.body?.snapshotIds) ? req.body.snapshotIds.map(value) : []),
  ].filter((id): id is string => id !== undefined);
  const templateIds = [
    value(req.params.templateId),
    value(req.body?.templateId),
    !req.path.includes('/snapshots') ? value(req.params.id) : undefined,
  ].filter((id): id is string => id !== undefined);
  const externalDbIds = [
    value(req.params.externalDbId),
    value(req.body?.externalDbId),
    value(req.query.externalDbId),
  ].filter((id): id is string => id !== undefined);
  for (const id of snapshotIds) references.push({ kind: 'reportSnapshot', id });
  for (const id of templateIds) references.push({ kind: 'reportTemplate', id });
  for (const id of externalDbIds) references.push({ kind: 'externalDb', id });
  return ownedResourcesTarget(references, requestedCompanyId(req));
};

export function requireCompanyPermission(
  resource: AuthorizationResource,
  action: AuthorizationAction,
  resolveTarget: AuthorizationTargetResolver
) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
    const target = await resolveTarget(req);
    assertOrThrow(target, 400, getServerTexts(res.locals?.lang).AUTHORIZATION_INVALID_INPUT);
    res.locals.authorizedCompany = await authorizeCompanyRequest(
      req,
      res,
      target,
      { kind: 'one', permission: { resource, action } },
      session.user.id
    );
    next();
  });
}

export function requireCompanyAdminOrPlatformCapability(
  capability: PlatformCapability,
  resolveTarget: AuthorizationTargetResolver
) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    const t = getServerTexts(res.locals?.lang);
    assertOrThrow(session, 401, t.AUTH_SESSION_REQUIRED);
    const target = await resolveTarget(req);
    assertOrThrow(target?.kind === 'company', 400, t.AUTHORIZATION_INVALID_INPUT);

    res.locals.authorizedCompany = await authorizeCompanyAdminOrPlatformCapability(
      session.user.id,
      target.companyId,
      capability,
      res.locals?.lang
    );
    next();
  });
}

export function requireAnyCompanyPermission(
  permissions: CompanyPermission[],
  resolveTarget: AuthorizationTargetResolver
) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
    const target = await resolveTarget(req);
    assertOrThrow(target, 400, getServerTexts(res.locals?.lang).AUTHORIZATION_INVALID_INPUT);
    res.locals.authorizedCompany = await authorizeCompanyRequest(
      req,
      res,
      target,
      {
        kind: 'anyOf',
        permissions: nonEmptyPermissions(permissions, res.locals?.lang),
      },
      session.user.id
    );
    next();
  });
}

export function requireAllCompanyPermissions(
  permissions: CompanyPermission[],
  resolveTarget: AuthorizationTargetResolver
) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
    const target = await resolveTarget(req);
    assertOrThrow(target, 400, getServerTexts(res.locals?.lang).AUTHORIZATION_INVALID_INPUT);
    res.locals.authorizedCompany = await authorizeCompanyRequest(
      req,
      res,
      target,
      {
        kind: 'allOf',
        permissions: nonEmptyPermissions(permissions, res.locals?.lang),
      },
      session.user.id
    );
    next();
  });
}

export function requirePlatformCapability(capability: PlatformCapability) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
    await checkPlatformCapability(session.user.id, capability, res.locals?.lang);
    next();
  });
}
