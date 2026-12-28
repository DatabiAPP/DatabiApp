import type { Request, Response } from 'express';
import { LOG_CATEGORIES, LOG_CATEGORY_PERMISSION, type EffectivePermission, type LogCategory } from '@ikxvxn/databi-sharedtypes';
import { companyAuthorizationFacade } from '../services/companyAuthorizationFacade.js';
import { confirmLogRestore, getLogChanges, getLogDetail, getLogItem, getLogPage, getLogRetention, getLogViewedRow, previewLogRestore, updateLogRetention } from '../services/logQueryService.js';
import { logger } from '../utils/logger.js';
import { assertOrThrow, asyncHandler } from '../utils/errorHandlerUtils.js';
import { getRequestSession } from '../utils/authorizationUtils.js';
import { getValidated } from '../middlewares/validateRequest.js';
import { getServerTexts } from '../i18n/index.js';
import type { logSchemas } from '../schemas/log.js';
import { runLogRetention } from '../services/logRetentionService.js';

async function effectiveLogPermissions(req: Request, res: Response, companyId: string): Promise<EffectivePermission[]> {
  const cached = res.locals.logPermissions as EffectivePermission[] | undefined;
  if (cached) return cached;
  const response = await companyAuthorizationFacade.getEffectivePermissions({
    actorId: getRequestSession(req).user.id,
    companyId,
    lang: res.locals?.lang,
  });
  return response.permissions.filter(permission => permission.resource === 'log');
}

function noStore(res: Response) {
  if (typeof res.setHeader === 'function') {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  }
}

function visibleCategories(permissions: readonly EffectivePermission[]): LogCategory[] {
  return LOG_CATEGORIES.filter(category =>
    permissions.some(permission => permission.action === LOG_CATEGORY_PERMISSION[category])
  );
}

function assertCategoryVisible(category: LogCategory, categories: readonly LogCategory[], lang?: string) {
  assertOrThrow(categories.includes(category), 403, getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED);
}

export const listLogs = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { query } = getValidated<typeof logSchemas.list>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const permissions = await effectiveLogPermissions(req, res, companyId);
  const categories = visibleCategories(permissions);
  if (query.category) assertCategoryVisible(query.category, categories, res.locals?.lang);
  const canReadResourceNames = permissions.some(
    permission => permission.action === 'read_resource_names'
  );
  const canReadAdvancedActivity = permissions.some(
    permission => permission.action === 'read_advanced_activity'
  );
  const canReadChanges = permissions.some(permission => String(permission.action) === 'read_detail');
  const canReadTraces = permissions.some(permission => String(permission.action) === 'read_traces');
  const canRestore = permissions.some(permission => String(permission.action) === 'restore');
  const page = await getLogPage({
    ...query,
    companyId,
    categories,
    canReadResourceNames,
    canReadChanges,
    canReadAdvancedActivity,
    canReadTraces,
    canRestore,
    lang: res.locals?.lang,
  });
  res.json(page);
});

export const getLog = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { params } = getValidated<typeof logSchemas.detail>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const permissions = await effectiveLogPermissions(req, res, companyId);
  const categories = visibleCategories(permissions);
  const canReadChanges = permissions.some(
    permission => String(permission.action) === 'read_detail'
  );
  const canReadAdvancedActivity = permissions.some(
    permission => permission.action === 'read_advanced_activity'
  );
  const canReadTraces = permissions.some(
    permission => String(permission.action) === 'read_traces'
  );
  const canReadResourceNames = permissions.some(
    permission => permission.action === 'read_resource_names'
  );
  const canRestore = permissions.some(
    permission => String(permission.action) === 'restore'
  );
  const detail = await getLogDetail({
    companyId,
    id: params.id,
    visibleCategories: categories,
    canReadChanges,
    canReadAdvancedActivity,
    canReadTraces,
    canRestore,
    canReadResourceNames,
    lang: res.locals?.lang,
  });
  res.json(detail);
});

export const getLogChangePage = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { params, query } = getValidated<typeof logSchemas.changes>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const permissions = await effectiveLogPermissions(req, res, companyId);
  const categories = visibleCategories(permissions);
  const canReadChanges = permissions.some(permission => String(permission.action) === 'read_detail');
  const canReadAdvancedActivity = permissions.some(
    permission => permission.action === 'read_advanced_activity'
  );
  assertOrThrow(
    canReadChanges || canReadAdvancedActivity,
    403,
    getServerTexts(res.locals?.lang).ERR_COMPANY_ACCESS_DENIED
  );
  const canReadResourceNames = permissions.some(permission => permission.action === 'read_resource_names');
  const changes = await getLogChanges({
    companyId,
    id: params.id,
    page: query.page,
    pageSize: query.pageSize,
    visibleCategories: categories,
    canReadChanges,
    canReadAdvancedActivity,
    canReadResourceNames,
    lang: res.locals?.lang,
  });
  res.json(changes);
});

export const getViewedRow = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { params } = getValidated<typeof logSchemas.detail>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const permissions = await effectiveLogPermissions(req, res, companyId);
  const fields = await getLogViewedRow({
    companyId,
    id: params.id,
    canReadAdvancedActivity: permissions.some(permission => permission.action === 'read_advanced_activity'),
    lang: res.locals.lang,
  });
  res.setHeader('Cache-Control', 'no-store');
  res.json(fields);
});

export const getRetention = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const companyId = res.locals.authorizedCompany.companyId;
  const settings = await getLogRetention(companyId);
  res.json(settings);
});

export const updateRetention = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { body } = getValidated<typeof logSchemas.updateRetention>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const session = getRequestSession(req);
  const settings = await updateLogRetention({
    ...body,
    companyId,
    actorId: session.user.id,
    correlationId: res.locals.requestId,
  });
  res.json(settings);
});

export const previewRestore = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { params } = getValidated<typeof logSchemas.restorePreview>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const session = getRequestSession(req);
  const categories = visibleCategories(await effectiveLogPermissions(req, res, companyId));
  const item = await getLogItem(companyId, params.id, categories);
  assertCategoryVisible(item.category, categories, res.locals?.lang);
  const detail = await getLogDetail({
    companyId,
    id: params.id,
    canReadChanges: true,
    canReadTraces: false,
    canRestore: true,
  });
  assertOrThrow(detail.detailStatus === 'available', 410, getServerTexts(res.locals?.lang).ERR_LOG_DETAIL_PURGED);
  const preview = await previewLogRestore({
    companyId,
    actorId: session.user.id,
    eventId: params.id,
    lang: res.locals?.lang,
  });
  res.json(preview);
});

export const confirmRestore = asyncHandler(async (req: Request, res: Response) => {
  noStore(res);
  const { params, body } = getValidated<typeof logSchemas.restore>(req);
  const companyId = res.locals.authorizedCompany.companyId;
  const session = getRequestSession(req);
  const result = await confirmLogRestore({
    previewId: body.previewId,
    mode: body.mode,
    companyId,
    actorId: session.user.id,
    eventId: params.id,
    lang: res.locals?.lang,
  });
  assertOrThrow(result.eventId === params.id, 409, getServerTexts(res.locals?.lang).ERR_LOG_RESTORE_PREVIEW_EXPIRED);
  res.json(result);
});

export const runRetentionCron = asyncHandler(async (req: Request, res: Response) => {
  const authorized = process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`;
  if (!authorized) {
    logger.warn({ event: 'logs.retention.cron.denied', result: 'denied', requestId: res.locals.requestId });
    assertOrThrow(false, 401, getServerTexts(res.locals?.lang).ERR_CRON_UNAUTHORIZED);
  }
  try {
    const result = await runLogRetention();
    logger.info({ event: 'logs.retention.cron.completed', result: 'success', requestId: res.locals.requestId });
    res.json({ ok: true, ...result });
  } catch (error: unknown) {
    logger.error({ event: 'logs.retention.cron.failed', result: 'failure', requestId: res.locals.requestId });
    throw error;
  }
});
