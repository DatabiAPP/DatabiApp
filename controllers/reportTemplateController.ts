import { type Request, type Response } from 'express';
import { asyncHandler, assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getAuthSessionFromCookie } from '../utils/authSession.js';
import { getServerTexts } from '../i18n/index.js';
import * as service from '../services/reportTemplateService.js';
import { getParamAsString } from '../utils/paramUtils.js';
import { waitUntil } from '@vercel/functions';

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
    ['csv', 'xlsx', 'pdf'].includes(body.format),
    400,
    getServerTexts(res.locals.lang).REPORT_EXPORT_FORMAT_INVALID
  );
  const snapshot = await service.createSnapshot(
    getParamAsString(req.params.templateId),
    body.format,
    sessionOrThrow(req, res),
    res.locals.lang
  );
  waitUntil(service.processSnapshot(String(snapshot._id), res.locals.lang));
  res.status(201).json(snapshot);
});

export const getSnapshot = asyncHandler(async (req, res) => {
  res.json(await service.getSnapshot(getParamAsString(req.params.id), sessionOrThrow(req, res), res.locals.lang));
});

export const deleteSnapshot = asyncHandler(async (req, res) => {
  await service.deleteSnapshot(getParamAsString(req.params.id), sessionOrThrow(req, res), res.locals.lang);
  res.status(204).send();
});
