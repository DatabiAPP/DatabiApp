import mongoose from 'mongoose';
import type {
  CompanyPermissionsResponse,
  EffectivePermission,
} from '@ikxvxn/databi-sharedtypes';
import ExternalDb from '../models/externalDbModel.js';
import { ReportSnapshot } from '../models/reportSnapshotModel.js';
import { ReportTemplate } from '../models/reportTemplateModel.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { AUTHORIZATION_CATALOG, getEffectivePermissions } from './authorizationService.js';

export type CompanyAuthorizationReference =
  | { kind: 'externalDb'; id: string }
  | { kind: 'reportTemplate'; id: string }
  | { kind: 'reportSnapshot'; id: string }
  | { kind: 'virtualParameter'; id: string };

export type CompanyAuthorizationTarget =
  | { kind: 'company'; companyId: string }
  | {
      kind: 'ownedResources';
      references: readonly [CompanyAuthorizationReference, ...CompanyAuthorizationReference[]];
      requestedCompanyId?: string;
    };

export type CompanyPermissionRequirement =
  | { kind: 'one'; permission: EffectivePermission }
  | { kind: 'anyOf'; permissions: readonly [EffectivePermission, ...EffectivePermission[]] }
  | { kind: 'allOf'; permissions: readonly [EffectivePermission, ...EffectivePermission[]] };

export const AUTHORIZED_SCOPE_BRAND: unique symbol = Symbol('AuthorizedCompanyScope');

export type AuthorizedCompanyContext = Readonly<{ companyId: string }>;

export type AuthorizedCompanyScope = AuthorizedCompanyContext &
  Readonly<{
    readonly [AUTHORIZED_SCOPE_BRAND]?: 'company';
    organizationId?: string;
    authzRevision?: string;
  }>;

export interface CompanyAuthorizationInput {
  actorId: string;
  target: CompanyAuthorizationTarget;
  requirement: CompanyPermissionRequirement;
  lang?: string;
}

export interface EffectiveCompanyPermissionsInput {
  actorId: string;
  companyId: string;
  lang?: string;
}

export interface CompanyAuthorizationFacade {
  authorize(input: CompanyAuthorizationInput): Promise<AuthorizedCompanyScope>;
  getEffectivePermissions(
    input: EffectiveCompanyPermissionsInput
  ): Promise<CompanyPermissionsResponse>;
}

async function loadEffectivePermissions({
  actorId,
  companyId,
  lang,
}: EffectiveCompanyPermissionsInput): Promise<CompanyPermissionsResponse> {
  return getEffectivePermissions(actorId, companyId, lang);
}

const catalog: Readonly<Record<string, readonly string[]>> = AUTHORIZATION_CATALOG;

function isRegisteredPermission(permission: EffectivePermission) {
  return catalog[permission.resource]?.includes(permission.action) ?? false;
}

async function externalDbCompany(id: string, lang?: string): Promise<string> {
  const texts = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(id), 404, texts.ERR_EXTERNAL_DB_NOT_FOUND);
  const externalDb = await ExternalDb.findById(id)
    .select('companyId')
    .lean<{ companyId?: unknown } | null>()
    .exec();
  assertOrThrow(externalDb, 404, texts.ERR_EXTERNAL_DB_NOT_FOUND);
  assertOrThrow(externalDb.companyId, 403, texts.ERR_COMPANY_ACCESS_DENIED);
  return String(externalDb.companyId);
}

async function resolveReference(
  reference: CompanyAuthorizationReference,
  lang?: string
): Promise<string> {
  const texts = getServerTexts(lang);
  switch (reference.kind) {
    case 'externalDb':
      return externalDbCompany(reference.id, lang);
    case 'reportTemplate': {
      assertOrThrow(mongoose.isValidObjectId(reference.id), 404, texts.REPORT_TEMPLATE_NOT_FOUND);
      const template = await ReportTemplate.findById(reference.id)
        .select('companyId')
        .lean<{ companyId: unknown } | null>()
        .exec();
      assertOrThrow(template, 404, texts.REPORT_TEMPLATE_NOT_FOUND);
      return String(template.companyId);
    }
    case 'reportSnapshot': {
      assertOrThrow(mongoose.isValidObjectId(reference.id), 404, texts.REPORT_SNAPSHOT_NOT_FOUND);
      const snapshot = await ReportSnapshot.findById(reference.id)
        .select('companyId')
        .lean<{ companyId: unknown } | null>()
        .exec();
      assertOrThrow(snapshot, 404, texts.REPORT_SNAPSHOT_NOT_FOUND);
      return String(snapshot.companyId);
    }
    case 'virtualParameter': {
      assertOrThrow(mongoose.isValidObjectId(reference.id), 404, texts.VIRTUALPARAM_NOT_FOUND);
      const parameter = await VirtualParamModel.findById(reference.id)
        .select('externalDbId')
        .lean<{ externalDbId: unknown } | null>()
        .exec();
      assertOrThrow(parameter, 404, texts.VIRTUALPARAM_NOT_FOUND);
      return externalDbCompany(String(parameter.externalDbId), lang);
    }
  }
}

async function resolveCompany(
  target: CompanyAuthorizationTarget,
  lang?: string
): Promise<string> {
  if (target.kind === 'company') return target.companyId;

  const texts = getServerTexts(lang);
  assertOrThrow(
    Array.isArray(target.references) && target.references.length > 0,
    400,
    texts.AUTHORIZATION_INVALID_INPUT
  );

  const uniqueReferences = new Map<string, CompanyAuthorizationReference>();
  for (const reference of target.references) {
    assertOrThrow(
      reference && typeof reference.id === 'string' && reference.id.length > 0,
      400,
      texts.AUTHORIZATION_INVALID_INPUT
    );
    uniqueReferences.set(`${reference.kind}:${reference.id}`, reference);
  }

  const companyIds = await Promise.all(
    [...uniqueReferences.values()].map(reference => resolveReference(reference, lang))
  );
  const [companyId, ...otherCompanyIds] = companyIds;
  assertOrThrow(companyId, 400, texts.AUTHORIZATION_INVALID_INPUT);
  assertOrThrow(
    otherCompanyIds.every(otherCompanyId => otherCompanyId === companyId) &&
      (!target.requestedCompanyId || target.requestedCompanyId === companyId),
    403,
    texts.ERR_COMPANY_ACCESS_DENIED
  );
  return companyId;
}

export const companyAuthorizationFacade: CompanyAuthorizationFacade = {
  async authorize({
    actorId,
    target,
    requirement,
    lang,
  }: CompanyAuthorizationInput): Promise<AuthorizedCompanyScope> {
    const companyId = await resolveCompany(target, lang);
    const permissions =
      requirement.kind === 'one' ? [requirement.permission] : requirement.permissions;
    assertOrThrow(
      permissions.length > 0 && permissions.every(isRegisteredPermission),
      400,
      getServerTexts(lang).AUTHORIZATION_INVALID_INPUT
    );

    const effectivePermissions = await loadEffectivePermissions({ actorId, companyId, lang });
    const effectiveKeys = new Set(
      effectivePermissions.permissions.map(permission => `${permission.resource}:${permission.action}`)
    );
    const matches = permissions.map(permission =>
      effectiveKeys.has(`${permission.resource}:${permission.action}`)
    );
    const allowed =
      requirement.kind === 'allOf' ? matches.every(Boolean) : matches.some(Boolean);
    assertOrThrow(allowed, 403, getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED);
    const scope: AuthorizedCompanyScope = { companyId };
    Object.defineProperties(scope, {
      [AUTHORIZED_SCOPE_BRAND]: { value: 'company', enumerable: false },
      ...(effectivePermissions.authzRevision
        ? {
            organizationId: {
              value: effectivePermissions.authzRevision.split(':')[0],
              enumerable: false,
            },
            authzRevision: {
              value: effectivePermissions.authzRevision,
              enumerable: false,
            },
          }
        : {}),
    });
    return scope;
  },

  getEffectivePermissions: loadEffectivePermissions,
};
