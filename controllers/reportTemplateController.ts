import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { getServerTexts } from '../i18n/index.js';
import * as service from '../services/reportTemplateService.js';
import { getParamAsString } from '../utils/paramUtils.js';
import { waitUntil } from '@vercel/functions';
import { Readable } from 'node:stream';

function sessionOrThrow(req: Request, res: Response) {
  const session = getAuthSessionFromCookie(req);
  assertOrThrow(session, 401, getServerTexts(res.locals.lang).AUTH_INVALID_TOKEN);
  return session;
}

export const listTemplates = asyncHandler(async (req, res) => {
  res.json(await service.listTemplates(sessionOrThrow(req, res), res.locals.lang));
});

export const createTemplate = asyncHandler(async (req, res) => {
  const template = await service.createTemplate(req.body ?? {}, sessionOrThrow(req, res), res.locals.lang);
  res.status(201).json(template);
});

export const getTemplate = asyncHandler(async (req, res) => {
  res.json(await service.getTemplate(getParamAsString(req.params.id), sessionOrThrow(req, res), res.locals.lang));
});

export const updateTemplate = asyncHandler(async (req, res) => {
  res.json(await service.updateTemplate(getParamAsString(req.params.id), req.body ?? {}, sessionOrThrow(req, res), res.locals.lang));
});

export const deleteTemplate = asyncHandler(async (req, res) => {
  await service.deleteTemplate(getParamAsString(req.params.id), sessionOrThrow(req, res), res.locals.lang);
  res.status(204).send();
});

export const listSnapshots = asyncHandler(async (req, res) => {
  res.json(await service.listSnapshots(sessionOrThrow(req, res), res.locals.lang));
});

export const createSnapshot = asyncHandler(async (req, res) => {
  const body = req.body ?? {};
  assertOrThrow(
    ['xlsx', 'pdf'].includes(body.format),
    400,
    getServerTexts(res.locals.lang).REPORT_EXPORT_FORMAT_INVALID
  );
  const snapshot = await service.createSnapshot(
    {
      templateId: req.params.templateId ? getParamAsString(req.params.templateId) : undefined,
      reportKey: body.reportKey,
      externalDbId: body.externalDbId,
      reportName: body.reportName,
      filters: body.filters,
      visibleColumns: body.visibleColumns,
      exportRows: body.rows,
      exportColumns: body.columns,
      exportSections: body.sections,
    },
    body.format,
    sessionOrThrow(req, res),
    res.locals.lang
  );
  waitUntil(service.processSnapshot(String(snapshot._id), res.locals.lang, body.sections));
  res.status(201).json(snapshot);
});

export const downloadSnapshot = asyncHandler(async (req, res) => {
  const file = await service.getSnapshotFile(
    getParamAsString(req.params.id),
    sessionOrThrow(req, res),
    res.locals.lang
  );
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${file.fileName.replace(/["\r\n]/g, '')}"`);
  Readable.fromWeb(file.stream).pipe(res);
});

export const getSnapshot = asyncHandler(async (req, res) => {
  const snapshot = await service.getSnapshot(
    getParamAsString(req.params.id),
    sessionOrThrow(req, res),
    res.locals.lang
  );
  const response = snapshot.toJSON();
  delete response.fileUrl;
  delete response.blobPathname;
  res.json(response);
});

export const deleteSnapshot = asyncHandler(async (req, res) => {
  await service.deleteSnapshot(getParamAsString(req.params.id), sessionOrThrow(req, res), res.locals.lang);
  res.status(204).send();
});
