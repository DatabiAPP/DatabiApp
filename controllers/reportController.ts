import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as reportService from '../services/reportService.js';
import { getServerTexts } from '../i18n/index.js';
import { getParamAsString } from '../utils/paramUtils.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import type { InvoiceReportRequest, InvoiceReportResponse } from '@ikxvxn/databi-sharedtypes';
import { generateReportFile } from '../reports/exportPipeline.js';

type ReportRequestPayload = Partial<InvoiceReportRequest> & {
  currency?: string;
  groupBy?: string;
  filterBy?: Record<string, unknown>;
  comparison?: { enabled?: boolean; offsetYears?: number; years?: number[] };
  search?: string;
  sortBy?: string;
  sortDirection?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
};

function getReportFilters(payload: ReportRequestPayload): Record<string, unknown> {
  return {
    ...((payload.filters ?? {}) as Record<string, unknown>),
    ...(payload.currency ? { currency: payload.currency } : {}),
    ...(payload.groupBy ? { groupBy: payload.groupBy } : {}),
    ...(payload.filterBy ? { filterBy: payload.filterBy } : {}),
    ...(payload.comparison ? { comparison: payload.comparison } : {}),
    ...(payload.search ? { search: payload.search } : {}),
    ...(payload.sortBy ? { sortBy: payload.sortBy } : {}),
    ...(payload.sortDirection ? { sortDirection: payload.sortDirection } : {}),
    ...(payload.page ? { page: payload.page } : {}),
    ...(payload.pageSize ? { pageSize: payload.pageSize } : {}),
  };
}

export const getReportCatalog = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const hasExternalDbId = req.query.externalDbId !== undefined;
  const externalDbId =
    typeof req.query.externalDbId === 'string' ? req.query.externalDbId : undefined;
  assertOrThrow(
    !hasExternalDbId || typeof req.query.externalDbId === 'string',
    400,
    t.ERR_EXTERNAL_DB_ID_INVALID
  );
  assertOrThrow(!hasExternalDbId || externalDbId, 400, t.ERR_EXTERNAL_DB_ID_INVALID);
  const session = externalDbId ? getAuthSessionFromCookie(req) : null;
  const reports = await reportService.getAvailableReports(
    externalDbId,
    session?.user.id,
    res.locals.lang
  );
  res.json(reports);
});

export const executeReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const reportKey = getParamAsString(req.params.reportKey);
  const payload = req.body as ReportRequestPayload;

  assertOrThrow(reportKey, 400, t.REPORT_KEY_REQUIRED);
  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);
  assertOrThrow(payload.externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);

  const result = await reportService.executeReport(
    reportKey,
    payload.externalDbId,
    session.user.id,
    getReportFilters(payload),
    res.locals.lang
  );
  if (reportKey === 'invoices') {
    res.json(result as unknown as InvoiceReportResponse);
    return;
  }

  res.json(result);
});

export const exportReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const reportKey = getParamAsString(req.params.reportKey);
  const payload = req.body as ReportRequestPayload;

  assertOrThrow(reportKey, 400, t.REPORT_KEY_REQUIRED);
  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);
  assertOrThrow(payload.externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);

  const result = await reportService.executeReport(
    reportKey,
    payload.externalDbId,
    session.user.id,
    getReportFilters(payload),
    res.locals.lang,
    { paginate: false }
  );

  res.json(result);
});

export const exportReportFile = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const reportKey = getParamAsString(req.params.reportKey);
  const payload = req.body as ReportRequestPayload & { format?: string; visibleColumns?: string[] };
  assertOrThrow(reportKey, 400, t.REPORT_KEY_REQUIRED);
  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);
  assertOrThrow(payload.externalDbId, 400, t.ERR_EXTERNAL_DB_ID_REQUIRED);
  assertOrThrow(
    ['csv', 'xlsx', 'pdf', 'print'].includes(payload.format ?? ''),
    400,
    t.REPORT_EXPORT_FORMAT_INVALID
  );
  const result = await reportService.executeReport(
    reportKey,
    payload.externalDbId,
    session.user.id,
    getReportFilters(payload),
    res.locals.lang,
    { paginate: false }
  );
  const file = await generateReportFile(
    reportKey,
    result,
    payload.format as 'csv' | 'xlsx' | 'pdf' | 'print',
    payload.visibleColumns,
    undefined,
    res.locals.lang
  );
  res.status(200).set({
    'Content-Type': file.contentType,
    'Content-Disposition': `${payload.format === 'print' ? 'inline' : 'attachment'}; filename="${file.fileName}"`,
    'Content-Length': String(file.body.byteLength),
  }).send(file.body);
});
