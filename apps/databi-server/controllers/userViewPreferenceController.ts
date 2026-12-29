import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { getServerTexts } from '../i18n/index.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { getAuthorizedCompanyId } from '../utils/authorizationUtils.js';
import { type viewPreferenceSchemas } from '../schemas/viewPreference.js';
import * as service from '../services/userViewPreferenceService.js';

function sessionOrThrow(req: Request, res: Response) {
  const session = getAuthSessionFromCookie(req);
  assertOrThrow(session, 401, getServerTexts(res.locals.lang).AUTH_INVALID_TOKEN);
  return session;
}

function scopeFromRequest(req: Request, res: Response) {
  const { params } = getValidated<typeof viewPreferenceSchemas.byView>(req);
  const session = sessionOrThrow(req, res);
  getAuthorizedCompanyId(res);
  return {
    userId: session.user.id,
    externalDbId: params.externalDbId,
    viewType: params.viewType,
    viewKey: params.viewKey,
  };
}

export const getPreference = asyncHandler(async (req, res) => {
  res.json(await service.getPreference(scopeFromRequest(req, res)));
});

export const updatePreference = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof viewPreferenceSchemas.update>(req);
  const scope = scopeFromRequest(req, res);
  assertOrThrow(
    (!('numberFormat' in body) && !('amountScale' in body)) || scope.viewType === 'report',
    400,
    getServerTexts(res.locals.lang).REPORT_NUMBER_FORMAT_REPORT_ONLY
  );
  res.json(await service.savePreference({ ...scope, ...body }));
});

export const deletePreference = asyncHandler(async (req, res) => {
  await service.deletePreference(scopeFromRequest(req, res));
  res.status(204).send();
});
