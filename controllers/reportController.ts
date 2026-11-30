import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as reportService from '../services/reportService.js';
import { getServerTexts } from '../i18n/index.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import type { InvoiceReportResponse } from '@ikxvxn/databi-sharedtypes';
import { generateReportFile } from '../reports/exportPipeline.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { reportSchemas } from '../schemas/report.js';
import { pickDefined } from '../schemas/common.js';
import { type z } from 'zod';

// Los datos llegan validados (schemas/report.ts): los filtros son JSON acotado y `filterBy` solo
// admite valores escalares, así que ninguno puede llevar operadores de MongoDB.
type ReportRequest = z.output<typeof reportSchemas.run.body>;

function getReportFilters(payload: ReportRequest): Record<string, unknown> {
  return {
    ...payload.filters,
    ...pickDefined({
      currency: payload.currency,
      groupBy: payload.groupBy,
      filterBy: payload.filterBy,
      comparison: payload.comparison,
      search: payload.search,
      sortBy: payload.sortBy,
      sortDirection: payload.sortDirection,
      page: payload.page,
      pageSize: payload.pageSize,
    }),
  };
}

export const getReportCatalog = asyncHandler(async (req: Request, res: Response) => {
  const { query } = getValidated<typeof reportSchemas.catalog>(req);
  const session = query.externalDbId ? getAuthSessionFromCookie(req) : null;
  const reports = await reportService.getAvailableReports(
    query.externalDbId,
    session?.user.id,
    res.locals.lang
  );
  res.json(reports);
});

export const executeReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const { params, body } = getValidated<typeof reportSchemas.run>(req);

  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);

  // El visor transforma los resultados en el cliente; los archivos descargables usan export-file.
  const result = await reportService.executeReport(
    params.reportKey,
    body.externalDbId,
    session.user.id,
    getReportFilters(body),
    res.locals.lang,
    { paginate: false }
  );
  if (params.reportKey === 'invoices') {
    res.json(result as unknown as InvoiceReportResponse);
    return;
  }

  res.json(result);
});

export const exportReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const { params, body } = getValidated<typeof reportSchemas.run>(req);

  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);

  const result = await reportService.executeReport(
    params.reportKey,
    body.externalDbId,
    session.user.id,
    getReportFilters(body),
    res.locals.lang,
    { paginate: false }
  );

  res.json(result);
});

export const exportReportFile = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const { params, body } = getValidated<typeof reportSchemas.exportFile>(req);

  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);

  const result = await reportService.executeReport(
    params.reportKey,
    body.externalDbId,
    session.user.id,
    getReportFilters(body),
    res.locals.lang,
    { paginate: false }
  );
  const definition = await reportService.getAuthorizedReportDefinition(
    params.reportKey,
    body.externalDbId,
    session.user.id,
    res.locals.lang
  );
  const file = await generateReportFile(
    definition,
    result,
    body.format,
    body.visibleColumns,
    undefined,
    res.locals.lang,
    undefined,
    body.sections,
    body.numberFormat
  );
  res.status(200).set({
    'Content-Type': file.contentType,
    'Content-Disposition': `${body.format === 'print' ? 'inline' : 'attachment'}; filename="${file.fileName}"`,
    'Content-Length': String(file.body.byteLength),
  }).send(file.body);
});

/** Reutiliza autorizacion y schema del reporte, devolviendo solo anos disponibles. */
export const getReportComparisonYears = asyncHandler(async (req: Request, res: Response) => {
  const session = getAuthSessionFromCookie(req);
  const { params, body } = getValidated<typeof reportSchemas.run>(req);
  assertOrThrow(session, 401, getServerTexts(res.locals.lang).AUTH_INVALID_TOKEN);
  res.json(await reportService.getReportComparisonOptions(
    params.reportKey, body.externalDbId, session.user.id, getReportFilters(body), res.locals.lang
  ));
});
