import { del, get, put } from '@vercel/blob';
import { Types } from 'mongoose';
import { ReportTemplate } from '../models/reportTemplateModel.js';
import { ReportSnapshot } from '../models/reportSnapshotModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { assertUserOwnsCompany, assertUserOwnsExternalDb } from '../utils/authorizationUtils.js';
import { executeReport } from './reportService.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { generateReportFile } from '../reports/exportPipeline.js';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';
import type { ReportTemplateSnapshotFormat } from '../reports/snapshotTypes.js';

interface TemplateInput {
  name?: string;
  module?: string;
  reportKey?: string;
  externalDbId?: string;
  filters?: Record<string, unknown>;
  visibleColumns?: string[];
  exportRows?: Record<string, unknown>[];
  exportColumns?: Array<{ key: string; label: string }>;
  exportSections?: Array<{
    title: string;
    columns: Array<{ key: string; label: string }>;
    rows: Record<string, unknown>[];
    kind?: 'table' | 'comparison';
  }>;
}

function objectId(value: string | undefined, message: string) {
  assertOrThrow(value && Types.ObjectId.isValid(value), 400, message);
  return new Types.ObjectId(value);
}

function getBlobToken(lang?: string): string {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  assertOrThrow(token, 500, getServerTexts(lang).REPORT_SNAPSHOT_GENERATION_FAILED);
  return token;
}

async function getTemplateForSession(id: string, session: AuthSession, lang?: string) {
  const t = getServerTexts(lang);
  const template = await ReportTemplate.findById(id);
  assertOrThrow(template, 404, t.REPORT_TEMPLATE_NOT_FOUND);
  assertUserOwnsCompany(session, String(template.companyId), lang);
  return template;
}

export async function createTemplate(input: TemplateInput, session: AuthSession, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(input.name?.trim(), 400, t.ERR_REQUIRED_FIELD('name'));
  assertOrThrow(input.reportKey, 400, t.ERR_REQUIRED_FIELD('reportKey'));
  const externalDbId = objectId(input.externalDbId, t.ERR_EXTERNAL_DB_ID_INVALID);
  await assertUserOwnsExternalDb(session, String(externalDbId), lang);
  const externalDb = (await (await import('../models/externalDbModel.js')).default
    .findById(externalDbId)
    .select('companyId')
    .lean()
    .exec()) as { companyId: Types.ObjectId } | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  const duplicateName = await ReportTemplate.exists({
    companyId: externalDb.companyId,
    name: { $regex: `^${escapeRegex(input.name!.trim())}$`, $options: 'i' },
  });
  assertOrThrow(!duplicateName, 409, t.REPORT_TEMPLATE_NAME_ALREADY_EXISTS);
  return ReportTemplate.create({
    companyId: externalDb.companyId,
    externalDbId,
    name: input.name!.trim(),
    module: input.module?.trim() || 'reports',
    reportKey: input.reportKey,
    filters: input.filters ?? {},
    visibleColumns: input.visibleColumns ?? [],
    createdBy: new Types.ObjectId(session.user.id),
  });
}

export async function listTemplates(session: AuthSession, lang?: string) {
  return ReportTemplate.find({ companyId: { $in: session.user.companyIds } })
    .sort({ updatedAt: -1 })
    .lean()
    .exec();
}

export async function getTemplate(id: string, session: AuthSession, lang?: string) {
  return getTemplateForSession(id, session, lang);
}

export async function updateTemplate(
  id: string,
  input: TemplateInput,
  session: AuthSession,
  lang?: string
) {
  const template = await getTemplateForSession(id, session, lang);
  if (input.externalDbId && input.externalDbId !== String(template.externalDbId)) {
    await assertUserOwnsExternalDb(session, input.externalDbId, lang);
    const externalDb = (await (await import('../models/externalDbModel.js')).default
      .findById(input.externalDbId)
      .select('companyId')
      .lean()
      .exec()) as { companyId: Types.ObjectId } | null;
    assertOrThrow(externalDb && String(externalDb.companyId) === String(template.companyId), 403, getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED);
    template.externalDbId = objectId(input.externalDbId, getServerTexts(lang).ERR_EXTERNAL_DB_ID_INVALID);
  }
  if (input.name !== undefined) template.name = input.name.trim();
  if (input.module !== undefined) template.module = input.module.trim();
  if (input.reportKey !== undefined) template.reportKey = input.reportKey;
  if (input.filters !== undefined) template.filters = input.filters;
  if (input.visibleColumns !== undefined) template.visibleColumns = input.visibleColumns;
  return template.save();
}

export async function deleteTemplate(id: string, session: AuthSession, lang?: string) {
  const template = await getTemplateForSession(id, session, lang);
  const snapshots = await ReportSnapshot.find({ templateId: template._id }).select('fileUrl');
  for (const snapshot of snapshots) {
    if (snapshot.fileUrl) await del(snapshot.fileUrl, { token: getBlobToken(lang) });
    await snapshot.deleteOne();
  }
  await template.deleteOne();
}

export async function createSnapshot(
  input: {
    templateId?: string;
    reportKey?: string;
    externalDbId?: string;
    reportName?: string;
    filters?: Record<string, unknown>;
    visibleColumns?: string[];
    exportRows?: Record<string, unknown>[];
    exportColumns?: Array<{
      key: string;
      label: string;
      format?: 'currency' | 'number' | 'percent';
    }>;
    exportSections?: Array<{
      title: string;
      columns: Array<{ key: string; label: string }>;
      rows: Record<string, unknown>[];
      kind?: 'table' | 'comparison';
    }>;
  },
  format: ReportTemplateSnapshotFormat,
  session: AuthSession,
  lang?: string
) {
  const texts = getServerTexts(lang);
  let companyId: Types.ObjectId;
  let reportKey: string;
  let externalDbId: Types.ObjectId;
  let reportName: string;
  let filters: Record<string, unknown>;
  let visibleColumns: string[];

  if (input.templateId) {
    const template = await getTemplateForSession(input.templateId, session, lang);
    companyId = template.companyId;
    reportKey = template.reportKey;
    externalDbId = template.externalDbId;
    reportName = input.reportName?.trim() || template.name;
    filters = template.filters;
    visibleColumns = template.visibleColumns;
  } else {
    const requestedReportKey = input.reportKey?.trim();
    assertOrThrow(requestedReportKey, 400, texts.ERR_REQUIRED_FIELD('reportKey'));
    externalDbId = objectId(input.externalDbId, texts.ERR_EXTERNAL_DB_ID_INVALID);
    await assertUserOwnsExternalDb(session, String(externalDbId), lang);
    const externalDb = await ExternalDb.findById(externalDbId).select('companyId').lean().exec() as {
      companyId: Types.ObjectId;
    } | null;
    assertOrThrow(externalDb, 404, texts.REPORT_EXTERNAL_DB_NOT_FOUND);
    companyId = externalDb.companyId;
    reportKey = requestedReportKey;
    reportName = input.reportName?.trim() || reportKey;
    filters = input.filters ?? {};
    visibleColumns = input.visibleColumns ?? [];
  }

  return ReportSnapshot.create({
    companyId,
    ...(input.templateId ? { templateId: new Types.ObjectId(input.templateId) } : {}),
    requestedBy: new Types.ObjectId(session.user.id),
    reportKey,
    externalDbId,
    reportName,
    filters,
    visibleColumns,
    exportRows: input.exportRows,
    exportColumns: input.exportColumns,
    exportSections: input.exportSections,
    format,
    status: 'pending',
  });
}

export async function processSnapshot(
  snapshotId: string,
  lang?: string,
  requestSections?: Array<{
    title: string;
    columns: Array<{ key: string; label: string }>;
    rows: Record<string, unknown>[];
    kind?: 'table' | 'comparison';
  }>
) {
  const texts = getServerTexts(lang);
  const snapshot = await ReportSnapshot.findById(snapshotId);
  assertOrThrow(snapshot, 404, texts.REPORT_SNAPSHOT_NOT_FOUND);
  let reportKey = snapshot.reportKey;
  let externalDbId = snapshot.externalDbId;
  let filters = snapshot.filters;
  let visibleColumns = snapshot.visibleColumns;
  const exportRows = snapshot.exportRows;
  const exportColumns = snapshot.exportColumns;
  const exportSections = snapshot.exportSections ?? requestSections;
  if ((!reportKey || !externalDbId) && snapshot.templateId) {
    const template = await ReportTemplate.findById(snapshot.templateId);
    assertOrThrow(
      template && String(template.companyId) === String(snapshot.companyId),
      404,
      texts.REPORT_TEMPLATE_NOT_FOUND
    );
    if (!template) throw new Error(texts.REPORT_TEMPLATE_NOT_FOUND);
    reportKey = template.reportKey;
    externalDbId = template.externalDbId;
    filters = template.filters;
    visibleColumns = template.visibleColumns;
  }
  assertOrThrow(reportKey && externalDbId, 500, texts.REPORT_TEMPLATE_NOT_FOUND);

  try {
    const result = exportRows && exportColumns
      ? { report: reportKey, filters, data: exportRows }
      : await executeReport(
          reportKey,
          String(externalDbId),
          String(snapshot.requestedBy),
          filters,
          lang,
          { paginate: false }
        );
    const file = await generateReportFile(
      reportKey,
      result,
      snapshot.format,
      visibleColumns,
      snapshot.reportName,
      lang,
      exportColumns,
      exportSections
    );
    snapshot.exportRows = undefined;
    snapshot.exportColumns = undefined;
    snapshot.exportSections = undefined;
    const pathname = `report-snapshots/${snapshot.companyId}/${snapshot.id}/${file.fileName}`;
    const blob = await put(pathname, file.body, {
      access: 'private',
      addRandomSuffix: false,
      contentType: file.contentType,
      token: getBlobToken(lang),
    });
    snapshot.status = 'completed';
    snapshot.fileUrl = blob.url;
    snapshot.blobPathname = blob.pathname;
    snapshot.fileName = file.fileName;
    snapshot.fileSize = file.body.byteLength;
    snapshot.generatedAt = new Date();
    snapshot.errorMessage = undefined;
    await snapshot.save();
  } catch (error) {
    snapshot.status = 'failed';
    snapshot.errorMessage =
      error instanceof Error
        ? error.message.slice(0, 1000)
        : texts.REPORT_SNAPSHOT_GENERATION_FAILED;
    await snapshot.save();
  }
  return snapshot;
}

export async function listSnapshots(session: AuthSession, lang?: string) {
  const snapshots = await ReportSnapshot.find({ companyId: { $in: session.user.companyIds } })
    .sort({ createdAt: -1 })
    .lean()
    .exec();
  return snapshots.map(({ fileUrl: _fileUrl, blobPathname: _blobPathname, ...snapshot }) => ({
    ...snapshot,
    reportName: snapshot.reportName ?? snapshot.reportKey,
  }));
}

export async function getSnapshot(id: string, session: AuthSession, lang?: string) {
  const snapshot = await ReportSnapshot.findById(id);
  assertOrThrow(snapshot, 404, getServerTexts(lang).REPORT_SNAPSHOT_NOT_FOUND);
  assertUserOwnsCompany(session, String(snapshot.companyId), lang);
  return snapshot;
}

export async function deleteSnapshot(id: string, session: AuthSession, lang?: string) {
  const snapshot = await getSnapshot(id, session, lang);
  if (snapshot.fileUrl) await del(snapshot.fileUrl, { token: getBlobToken(lang) });
  await snapshot.deleteOne();
}

export async function getSnapshotFile(id: string, session: AuthSession, lang?: string) {
  const snapshot = await getSnapshot(id, session, lang);
  const texts = getServerTexts(lang);
  assertOrThrow(
    snapshot.status === 'completed' && (snapshot.blobPathname || snapshot.fileUrl),
    409,
    texts.REPORT_SNAPSHOT_NOT_FOUND
  );
  const blob = snapshot.fileUrl
    ? await get(snapshot.fileUrl, { access: 'private', token: getBlobToken(lang) })
    : null;
  if (blob?.statusCode === 200) {
    return {
      stream: blob.stream,
      contentType: blob.blob.contentType,
      fileName: snapshot.fileName ?? `${snapshot.reportName}.${snapshot.format}`,
    };
  }
  assertOrThrow(snapshot.fileUrl, 502, texts.REPORT_SNAPSHOT_GENERATION_FAILED);
  const response = await fetch(snapshot.fileUrl);
  assertOrThrow(response.ok, 502, texts.REPORT_SNAPSHOT_GENERATION_FAILED);
  return {
    stream: new ReadableStream({
      async start(controller) {
        controller.enqueue(new Uint8Array(await response.arrayBuffer()));
        controller.close();
      },
    }),
    contentType: response.headers.get('content-type') ?? 'application/octet-stream',
    fileName: snapshot.fileName ?? `${snapshot.reportName}.${snapshot.format}`,
  };
}
