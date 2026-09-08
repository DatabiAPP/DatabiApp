import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as reportService from '../services/reportService.js';
import { getServerTexts } from '../i18n/index.js';
import { getParamAsString } from '../utils/paramUtils.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';

export const getReportCatalog = asyncHandler(async (_req: Request, res: Response) => {
  res.json(await reportService.getAvailableReports());
});

export const executeReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const reportKey = getParamAsString(req.params.reportKey);
  const payload = req.body as {
    externalDbId?: string;
    filters?: Record<string, unknown>;
  };

  assertOrThrow(reportKey, 400, t.REPORT_KEY_REQUIRED);
  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);
  assertOrThrow(payload.externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);

  const result = await reportService.executeReport(
    reportKey,
    payload.externalDbId,
    session.user.id,
    payload.filters ?? {},
    res.locals.lang
  );
  res.json(result);
});
