import { type Request, type Response } from 'express';
import mongoose from 'mongoose';
import { type AuthSession } from '@ikxvxn/databi-sharedtypes';
import ExternalDb from '../models/externalDbModel.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { assertOrThrow } from './errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

// Helpers de autorización por tenant: verifican que el usuario autenticado
// (req.authSession, adjuntado por el middleware requireAuth) tenga acceso al
// recurso solicitado. Complementan a requireAuth (autenticación) — esto es
// autorización: "¿este usuario puede tocar este recurso puntual?".

// Sesión que dejó `requireAuth`. Si una ruta olvidó ese middleware falla cerrado (401).
export function getRequestSession(req: Request): AuthSession {
  assertOrThrow(req.authSession, 401, getServerTexts().AUTH_SESSION_REQUIRED);
  return req.authSession;
}

export function getAuthorizedCompanyId(res: Response): string {
  const companyId = res.locals.authorizedCompany?.companyId;
  assertOrThrow(companyId, 403, getServerTexts(res.locals?.lang).ERR_COMPANY_ACCESS_DENIED);
  return companyId;
}

export function assertUserOwnsCompany(session: AuthSession, companyId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(
    session.user.companyIds.map(String).includes(String(companyId)),
    403,
    t.ERR_COMPANY_ACCESS_DENIED
  );
}

export async function assertUserOwnsExternalDb(
  session: AuthSession,
  externalDbId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(externalDbId), 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
  const externalDb = await ExternalDb.findById(externalDbId)
    .select('companyId')
    .lean<{ companyId: unknown } | null>();
  assertOrThrow(externalDb, 404, t.ERR_EXTERNAL_DB_NOT_FOUND);
  assertUserOwnsCompany(session, String(externalDb.companyId), lang);
}

export async function assertUserOwnsVirtualParam(
  session: AuthSession,
  virtualParamId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertOrThrow(mongoose.isValidObjectId(virtualParamId), 404, t.VIRTUALPARAM_NOT_FOUND);
  const virtualParam = await VirtualParamModel.findById(virtualParamId)
    .select('externalDbId')
    .lean<{ externalDbId: unknown } | null>();
  assertOrThrow(virtualParam, 404, t.VIRTUALPARAM_NOT_FOUND);
  await assertUserOwnsExternalDb(session, String(virtualParam.externalDbId), lang);
}
