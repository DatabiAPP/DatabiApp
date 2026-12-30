import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as reportService from '../services/reportService.js';
import { getServerTexts } from '../i18n/index.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { getReportTexts, type InvoiceReportResponse } from '@ikxvxn/databi-sharedtypes';
import { generateReportFile } from '../reports/exportPipeline.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { reportSchemas } from '../schemas/report.js';
import { pickDefined } from '../schemas/common.js';
import { type z } from 'zod';
import { getAuthorizedCompanyId } from '../utils/authorizationUtils.js';
import {
  recordCommittedCompanyLog,
  recordCompanyLogWithLowLatency,
  type CompanyLogInput,
} from '../services/logService.js';
import { omitPaginationFromReportFilters } from '../utils/logSafety.js';
import { setReportRevisionHeader } from '../reports/reportExecutionCache.js';

// Los datos llegan validados (schemas/report.ts): los filtros son JSON acotado y `filterBy` solo
// admite valores escalares, así que ninguno puede llevar operadores de MongoDB.
type ReportRequest = z.output<typeof reportSchemas.run.body>;

function reportReference(reportKey: string, lang?: string) {
  return {
    type: 'report',
    id: reportKey,
    label: getReportTexts(lang).reportAliases[reportKey]?.name ?? reportKey,
  };
}

export function reportExportLog(input: {
  companyId: string;
  actorId: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  visibleColumns?: string[];
  requestId?: string;
  lang?: string;
  result: 'success' | 'failure';
}): CompanyLogInput {
  const report = reportReference(input.reportKey, input.lang);
  return {
    companyId: input.companyId,
    category: 'advanced_activity',
    actionCode: input.result === 'success' ? 'report.export.completed' : 'report.export.failed',
    result: input.result,
    actor: { type: 'user', id: input.actorId },
    entity: report,
    context: {
      dataSource: { type: 'data_source', id: input.externalDbId },
      report,
    },
    changes: [
      { id: 'filters', field: 'filters', after: omitPaginationFromReportFilters(input.filters) },
      ...(input.visibleColumns
        ? [{ id: 'visibleColumns', field: 'visibleColumns', after: input.visibleColumns }]
        : []),
    ],
    correlationId: input.requestId,
  };
}

export function reportQueryLog(input: {
  companyId: string;
  actorId: string;
  reportKey: string;
  externalDbId: string;
  filters: Record<string, unknown>;
  requestId?: string;
  lang?: string;
  result: 'success' | 'failure';
}): CompanyLogInput {
  const report = reportReference(input.reportKey, input.lang);
  return {
    companyId: input.companyId,
    category: 'advanced_activity',
    actionCode: 'report.query.executed',
    result: input.result,
    actor: { type: 'user', id: input.actorId },
    entity: report,
    context: {
      dataSource: { type: 'data_source', id: input.externalDbId },
      report,
    },
    changes: [
      { id: 'filters', field: 'filters', after: omitPaginationFromReportFilters(input.filters) },
    ],
    correlationId: input.requestId,
  };
}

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
    res.locals.lang,
    query.externalDbId
      ? {
          authorizedCompanyId: getAuthorizedCompanyId(res),
          onContextResolved: ({ companyId, reportDataRevision }) => {
            setReportRevisionHeader(res, companyId, reportDataRevision);
          },
        }
      : undefined
  );
  res.json(reports);
});

export const executeReport = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const { params, body } = getValidated<typeof reportSchemas.run>(req);

  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);

  const authorizedCompanyId = getAuthorizedCompanyId(res);
  // El visor transforma los resultados en el cliente; los archivos descargables usan export-file.
  const filters = getReportFilters(body);
  let result: Awaited<ReturnType<typeof reportService.executeReport>>;
  try {
    result = await reportService.executeReport(
      params.reportKey,
      body.externalDbId,
      session.user.id,
      filters,
      res.locals.lang,
      {
        paginate: true,
        authorizedCompanyId,
        onContextResolved: ({ companyId, reportDataRevision }) => {
          setReportRevisionHeader(res, companyId, reportDataRevision);
        },
      }
    );
  } catch (error) {
    recordCompanyLogWithLowLatency(reportQueryLog({
      companyId: authorizedCompanyId,
      actorId: session.user.id,
      reportKey: params.reportKey,
      externalDbId: body.externalDbId,
      filters,
      requestId: res.locals.requestId,
      lang: res.locals.lang,
      result: 'failure',
    }));
    throw error;
  }
  if (body.page === undefined || body.page === 1) {
    recordCompanyLogWithLowLatency(reportQueryLog({
      companyId: authorizedCompanyId,
      actorId: session.user.id,
      reportKey: params.reportKey,
      externalDbId: body.externalDbId,
      filters,
      requestId: res.locals.requestId,
      lang: res.locals.lang,
      result: 'success',
    }));
  }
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

  const authorizedCompanyId = getAuthorizedCompanyId(res);
  const filters = getReportFilters(body);
  let result: Awaited<ReturnType<typeof reportService.executeReport>>;
  try {
    result = await reportService.executeReport(
      params.reportKey,
      body.externalDbId,
      session.user.id,
      filters,
      res.locals.lang,
      {
        paginate: false,
        authorizedCompanyId,
        onContextResolved: ({ companyId, reportDataRevision }) => {
          setReportRevisionHeader(res, companyId, reportDataRevision);
        },
      }
    );
  } catch (error) {
    await recordCommittedCompanyLog(reportExportLog({
      companyId: authorizedCompanyId,
      actorId: session.user.id,
      reportKey: params.reportKey,
      externalDbId: body.externalDbId,
      filters,
      requestId: res.locals.requestId,
      lang: res.locals.lang,
      result: 'failure',
    }));
    throw error;
  }
  await recordCommittedCompanyLog(reportExportLog({
    companyId: authorizedCompanyId,
    actorId: session.user.id,
    reportKey: params.reportKey,
    externalDbId: body.externalDbId,
    filters,
    requestId: res.locals.requestId,
    lang: res.locals.lang,
    result: 'success',
  }));

  res.json(result);
});

export const exportReportFile = asyncHandler(async (req: Request, res: Response) => {
  const t = getServerTexts(res.locals.lang);
  const session = getAuthSessionFromCookie(req);
  const { params, body } = getValidated<typeof reportSchemas.exportFile>(req);

  assertOrThrow(session, 401, t.AUTH_INVALID_TOKEN);

  const companyId = getAuthorizedCompanyId(res);
  const filters = getReportFilters(body);
  let file: Awaited<ReturnType<typeof generateReportFile>>;
  try {
    assertOrThrow(
      filters.optionFilters === undefined || body.sections === undefined,
      400,
      t.REPORT_FILTER_INVALID
    );
    const result = await reportService.executeReport(
      params.reportKey,
      body.externalDbId,
      session.user.id,
      filters,
      res.locals.lang,
      {
        paginate: false,
        authorizedCompanyId: companyId,
        onContextResolved: ({ companyId: resolvedCompanyId, reportDataRevision }) => {
          setReportRevisionHeader(res, resolvedCompanyId, reportDataRevision);
        },
      }
    );
    const definition = await reportService.getAuthorizedReportDefinition(
      params.reportKey,
      body.externalDbId,
      session.user.id,
      res.locals.lang,
      { authorizedCompanyId: companyId }
    );
    file = await generateReportFile(
      definition,
      result,
      body.format,
      body.visibleColumns,
      undefined,
      res.locals.lang,
      undefined,
      body.sections,
      body.numberFormat,
      body.amountScale
    );
  } catch (error) {
    await recordCommittedCompanyLog(reportExportLog({
      companyId,
      actorId: session.user.id,
      reportKey: params.reportKey,
      externalDbId: body.externalDbId,
      filters,
      visibleColumns: body.visibleColumns,
      requestId: res.locals.requestId,
      lang: res.locals.lang,
      result: 'failure',
    }));
    throw error;
  }
  await recordCommittedCompanyLog(reportExportLog({
    companyId,
    actorId: session.user.id,
    reportKey: params.reportKey,
    externalDbId: body.externalDbId,
    filters,
    visibleColumns: body.visibleColumns,
    requestId: res.locals.requestId,
    lang: res.locals.lang,
    result: 'success',
  }));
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
    params.reportKey,
    body.externalDbId,
    session.user.id,
    getReportFilters(body),
    res.locals.lang,
    {
      authorizedCompanyId: getAuthorizedCompanyId(res),
      onContextResolved: ({ companyId, reportDataRevision }) => {
        setReportRevisionHeader(res, companyId, reportDataRevision);
      },
    }
  ));
});
