import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { getServerTexts } from '../i18n/index.js';
import * as service from '../services/reportTemplateService.js';
import { waitUntil } from '@vercel/functions';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { getValidated } from '../middlewares/validateRequest.js';
import { type reportTemplateSchemas } from '../schemas/report.js';
import { pickDefined } from '../schemas/common.js';
import { getAuthorizedCompanyId } from '../utils/authorizationUtils.js';
import { recordCommittedCompanyLog } from '../services/logService.js';

// Los datos llegan validados (schemas/report.ts); cada handler arma explícitamente lo que se escribe.

function sessionOrThrow(req: Request, res: Response) {
  const session = req.authSession ?? getAuthSessionFromCookie(req);
  assertOrThrow(session, 401, getServerTexts(res.locals.lang).AUTH_INVALID_TOKEN);
  return session;
}

export const listTemplates = asyncHandler(async (req, res) => {
  getValidated<typeof reportTemplateSchemas.list>(req);
  const companyId = getAuthorizedCompanyId(res);
  res.json(await service.listTemplates(companyId));
});

export const createTemplate = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof reportTemplateSchemas.create>(req);
  const companyId = getAuthorizedCompanyId(res);
  const template = await service.createTemplate(
    pickDefined({
      name: body.name,
      module: body.module,
      reportKey: body.reportKey,
      externalDbId: body.externalDbId,
      filters: body.filters,
    }),
    sessionOrThrow(req, res).user.id,
    companyId,
    res.locals.lang
  );
  res.status(201).json(template);
});

export const getTemplate = asyncHandler(async (req, res) => {
  const { params } = getValidated<typeof reportTemplateSchemas.byId>(req);
  const companyId = getAuthorizedCompanyId(res);
  const template = await service.getTemplate(params.id, companyId, res.locals.lang);
  res.json(template);
});

export const updateTemplate = asyncHandler(async (req, res) => {
  const { params, body } = getValidated<typeof reportTemplateSchemas.update>(req);
  const companyId = getAuthorizedCompanyId(res);
  res.json(
    await service.updateTemplate(
      params.id,
      pickDefined({
        name: body.name,
        module: body.module,
        reportKey: body.reportKey,
        externalDbId: body.externalDbId,
        filters: body.filters,
      }),
      companyId,
      sessionOrThrow(req, res).user.id,
      res.locals.lang
    )
  );
});

export const deleteTemplate = asyncHandler(async (req, res) => {
  const { params } = getValidated<typeof reportTemplateSchemas.byId>(req);
  await service.deleteTemplate(
    params.id,
    getAuthorizedCompanyId(res),
    sessionOrThrow(req, res).user.id,
    res.locals.lang
  );
  res.status(204).send();
});

export const listSnapshots = asyncHandler(async (req, res) => {
  getValidated<typeof reportTemplateSchemas.listSnapshots>(req);
  const companyId = getAuthorizedCompanyId(res);
  res.json(await service.listSnapshots(companyId));
});

export const createSnapshot = asyncHandler(async (req, res) => {
  const { params, body } = getValidated<typeof reportTemplateSchemas.createSnapshot>(req);
  const companyId = getAuthorizedCompanyId(res);
  const snapshot = await service.createSnapshot(
    {
      templateId: params.templateId,
      reportKey: body.reportKey,
      externalDbId: body.externalDbId,
      reportName: body.reportName,
      filters: body.filters,
      visibleColumns: body.visibleColumns,
      exportRows: body.rows,
      exportColumns: body.columns,
      exportSections: body.sections,
      numberFormat: body.numberFormat,
      amountScale: body.amountScale,
    },
    body.format,
    sessionOrThrow(req, res).user.id,
    companyId,
    res.locals.lang
  );
  waitUntil(service.processSnapshot(String(snapshot._id), res.locals.lang));
  res.status(201).json(service.snapshotResponse(snapshot));
});

export const downloadSnapshot = asyncHandler(async (req, res) => {
  const { params, query } = getValidated<typeof reportTemplateSchemas.downloadSnapshot>(req);
  const companyId = getAuthorizedCompanyId(res);
  const actorId = sessionOrThrow(req, res).user.id;
  const snapshot = await service.getSnapshot(params.id, companyId, res.locals.lang);
  const file = await service.getSnapshotFile(
    params.id,
    companyId,
    res.locals.lang
  );
  await recordCommittedCompanyLog(service.snapshotAccessLog(
    snapshot,
    query.purpose === 'preview' ? 'previewed' : 'downloaded',
    actorId,
    res.locals.requestId
  ));
  res.attachment(file.fileName);
  res.setHeader('Content-Type', file.contentType);
  await pipeline(Readable.fromWeb(file.stream), res);
});

export const getSnapshot = asyncHandler(async (req, res) => {
  const { params } = getValidated<typeof reportTemplateSchemas.byId>(req);
  const snapshot = await service.getSnapshot(
    params.id,
    getAuthorizedCompanyId(res),
    res.locals.lang
  );
  res.json(service.snapshotResponse(snapshot));
});

export const deleteSnapshot = asyncHandler(async (req, res) => {
  const { params } = getValidated<typeof reportTemplateSchemas.byId>(req);
  await service.deleteSnapshot(
    params.id,
    getAuthorizedCompanyId(res),
    res.locals.lang,
    sessionOrThrow(req, res).user.id
  );
  res.status(204).send();
});

export const bulkDownloadSnapshots = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof reportTemplateSchemas.bulkSnapshots>(req);
  const session = sessionOrThrow(req, res);
  const result = await service.bulkDownloadSnapshots(
    body,
    getAuthorizedCompanyId(res),
    session.user.id,
    res.locals.lang
  );
  res.attachment('reportes.zip');
  res.type('application/zip');
  res.send(result.archive);
});

export const bulkDeleteSnapshots = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof reportTemplateSchemas.bulkSnapshots>(req);
  const session = sessionOrThrow(req, res);
  res.json(
    await service.bulkDeleteSnapshots(
      body,
      getAuthorizedCompanyId(res),
      session.user.id,
      res.locals.lang
    )
  );
});

export const emailSnapshots = asyncHandler(async (req, res) => {
  const { body } = getValidated<typeof reportTemplateSchemas.bulkSnapshots>(req);
  const session = sessionOrThrow(req, res);
  assertOrThrow(
    session.user.email,
    422,
    getServerTexts(res.locals.lang).AUTH_EMAIL_REQUIRED
  );
  res.json(
    await service.emailSnapshots(
      body,
      getAuthorizedCompanyId(res),
      session.user.id,
      session.user.email,
      res.locals.lang
    )
  );
});
