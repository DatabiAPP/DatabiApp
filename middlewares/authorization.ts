import { type Request, type Response, type NextFunction } from 'express';
import mongoose from 'mongoose';
import ExternalDb from '../models/externalDbModel.js';
import { ReportSnapshot } from '../models/reportSnapshotModel.js';
import { ReportTemplate } from '../models/reportTemplateModel.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import {
  AUTHORIZATION_CATALOG,
  requireCompanyPermission as checkCompanyPermission,
  requirePlatformCapability as checkPlatformCapability,
} from '../services/authorizationService.js';
import { getServerTexts } from '../i18n/index.js';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getValidated } from './validateRequest.js';
import type { virtualParamSchemas } from '../schemas/virtualParam.js';
import type { PlatformCapability } from '../models/authorizationModels.js';

type AuthorizationResource = keyof typeof AUTHORIZATION_CATALOG;
type AuthorizationAction = (typeof AUTHORIZATION_CATALOG)[AuthorizationResource][number];
export type CompanyResolver = (req: Request) => Promise<string | null>;

const value = (input: unknown) =>
  typeof input === 'string' && input.length > 0 ? input : undefined;

async function companyFromExternalDbId(id: string | undefined, lang?: string) {
  if (!id) return null;
  assertOrThrow(mongoose.isValidObjectId(id), 404, getServerTexts(lang).ERR_EXTERNAL_DB_NOT_FOUND);
  const externalDb = await ExternalDb.findById(id).select('companyId').lean<{ companyId: unknown } | null>();
  assertOrThrow(externalDb, 404, getServerTexts(lang).ERR_EXTERNAL_DB_NOT_FOUND);
  return String(externalDb.companyId);
}

export const resolveCompanyPath: CompanyResolver = async req =>
  value(req.params.companyId) ??
  value(req.params.id) ??
  value(req.body?.companyId) ??
  value(req.query.companyId) ??
  null;

export const resolveExternalDbCompany: CompanyResolver = async req => {
  const lang = req.res?.locals?.lang;
  const externalDbId =
    value(req.params.externalDbId) ??
    (req.baseUrl.endsWith('/external-dbs') ? value(req.params.id) : undefined) ??
    value(req.body?.externalDbId) ??
    value(req.query.externalDbId);
  const companyId =
    value(req.params.companyId) ?? value(req.body?.companyId) ?? value(req.query.companyId);
  const resolved = await companyFromExternalDbId(externalDbId, lang);
  if (resolved && companyId) {
    assertOrThrow(
      resolved === companyId,
      403,
      getServerTexts(lang).ERR_EXTERNAL_DB_COMPANY_MISMATCH
    );
  }
  return resolved ?? companyId ?? null;
};

export const resolveVirtualParamCompany: CompanyResolver = async req => {
  const lang = req.res?.locals?.lang;
  const paramId = value(req.params.id);
  if (paramId && mongoose.isValidObjectId(paramId)) {
    const parameter = await VirtualParamModel.findById(paramId)
      .select('externalDbId')
      .lean<{ externalDbId: unknown } | null>();
    assertOrThrow(parameter, 404, getServerTexts(lang).VIRTUALPARAM_NOT_FOUND);
    return companyFromExternalDbId(String(parameter.externalDbId), lang);
  }
  return resolveExternalDbCompany(req);
};

export const resolveVirtualParamListCompany: CompanyResolver = async req => {
  const { query } = getValidated<typeof virtualParamSchemas.list>(req);
  if (!query.externalDbIds?.length) return resolveExternalDbCompany(req);

  const texts = getServerTexts(req.res?.locals?.lang);
  const ids = [...new Set(query.externalDbIds.map(id => id.toLowerCase()))];
  const sources = await ExternalDb.find({ _id: { $in: ids } }).select('companyId').lean();
  assertOrThrow(sources.length === ids.length, 404, texts.ERR_EXTERNAL_DB_NOT_FOUND);
  const companyIds = new Set(sources.map(source => String(source.companyId)));
  assertOrThrow(companyIds.size === 1, 403, texts.ERR_EXTERNAL_DB_COMPANY_MISMATCH);
  return String(sources[0].companyId);
};

export const resolveReportTemplateCompany: CompanyResolver = async req => {
  const lang = req.res?.locals?.lang;
  const snapshotId =
    value(req.params.snapshotId) ??
    (req.path.match(/^\/snapshots\/[^/]+(?:\/download)?$/) ? value(req.params.id) : undefined);
  if (snapshotId && mongoose.isValidObjectId(snapshotId)) {
    const snapshot = await ReportSnapshot.findById(snapshotId)
      .select('companyId')
      .lean<{ companyId: unknown } | null>();
    assertOrThrow(snapshot, 404, getServerTexts(lang).REPORT_SNAPSHOT_NOT_FOUND);
    return String(snapshot.companyId);
  }
  const templateId =
    value(req.params.templateId) ??
    (!req.path.includes('/snapshots') ? value(req.params.id) : undefined);
  if (templateId && mongoose.isValidObjectId(templateId)) {
    const template = await ReportTemplate.findById(templateId)
      .select('companyId')
      .lean<{ companyId: unknown } | null>();
    assertOrThrow(template, 404, getServerTexts(lang).REPORT_TEMPLATE_NOT_FOUND);
    return String(template.companyId);
  }
  return resolveExternalDbCompany(req);
};

export function requireCompanyPermission(
  resource: AuthorizationResource,
  action: AuthorizationAction,
  resolveCompany: CompanyResolver
) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
    const companyId = await resolveCompany(req);
    assertOrThrow(companyId, 400, getServerTexts(res.locals?.lang).AUTHORIZATION_INVALID_INPUT);
    await checkCompanyPermission(
      session.user.id,
      companyId,
      resource,
      action,
      res.locals?.lang
    );
    next();
  });
}

export function requireAnyCompanyPermission(
  permissions: Array<{ resource: AuthorizationResource; action: AuthorizationAction }>,
  resolveCompany: CompanyResolver
) {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const session = req.authSession;
    assertOrThrow(session, 401, getServerTexts(res.locals?.lang).AUTH_SESSION_REQUIRED);
    const companyId = await resolveCompany(req);
    assertOrThrow(companyId, 400, getServerTexts(res.locals?.lang).AUTHORIZATION_INVALID_INPUT);
    const allowed = await Promise.all(
      permissions.map(permission =>
        checkCompanyPermission(
          session.user.id,
          companyId,
          permission.resource,
          permission.action,
          res.locals?.lang
        ).then(() => true, error => {
          if (typeof error === 'object' && error !== null && 'status' in error && error.status === 403) {
            return false;
          }
          throw error;
        })
      )
    );
    assertOrThrow(
      allowed.some(Boolean),
      403,
      getServerTexts(res.locals?.lang).ERR_COMPANY_ACCESS_DENIED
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
