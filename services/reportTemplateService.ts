import { del, put } from '@vercel/blob';
import { Types } from 'mongoose';
import { ReportTemplate } from '../models/reportTemplateModel.js';
import { ReportSnapshot } from '../models/reportSnapshotModel.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { assertUserOwnsCompany, assertUserOwnsExternalDb } from '../utils/authorizationUtils.js';
import { executeReport } from './reportService.js';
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
}

function objectId(value: string | undefined, message: string) {
  assertOrThrow(value && Types.ObjectId.isValid(value), 400, message);
  return new Types.ObjectId(value);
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
    name: { $regex: `^${input.name!.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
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
    if (snapshot.fileUrl) await del(snapshot.fileUrl);
    await snapshot.deleteOne();
  }
  await template.deleteOne();
}

export async function createSnapshot(
  templateId: string,
  format: ReportTemplateSnapshotFormat,
  session: AuthSession,
  lang?: string
) {
  const template = await getTemplateForSession(templateId, session, lang);
  return ReportSnapshot.create({
    companyId: template.companyId,
    templateId: template._id,
    requestedBy: new Types.ObjectId(session.user.id),
    format,
    status: 'pending',
  });
}

export async function processSnapshot(snapshotId: string, lang?: string) {
  const texts = getServerTexts(lang);
  const snapshot = await ReportSnapshot.findById(snapshotId);
  assertOrThrow(snapshot, 404, texts.REPORT_SNAPSHOT_NOT_FOUND);
  const template = await ReportTemplate.findById(snapshot.templateId);
  assertOrThrow(template, 404, texts.REPORT_TEMPLATE_NOT_FOUND);

  try {
    const result = await executeReport(
      template.reportKey,
      String(template.externalDbId),
      String(snapshot.requestedBy),
      template.filters,
      lang,
      { paginate: false }
    );
    const file = await generateReportFile(
      template.reportKey,
      result,
      snapshot.format,
      template.visibleColumns,
      lang
    );
    const pathname = `report-snapshots/${template.companyId}/${snapshot.id}/${file.fileName}`;
    const blob = await put(pathname, file.body, {
      access: 'public',
      addRandomSuffix: false,
      contentType: file.contentType,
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
  return ReportSnapshot.find({ companyId: { $in: session.user.companyIds } })
    .sort({ createdAt: -1 })
    .lean()
    .exec();
}

export async function getSnapshot(id: string, session: AuthSession, lang?: string) {
  const snapshot = await ReportSnapshot.findById(id);
  assertOrThrow(snapshot, 404, getServerTexts(lang).REPORT_SNAPSHOT_NOT_FOUND);
  assertUserOwnsCompany(session, String(snapshot.companyId), lang);
  return snapshot;
}

export async function deleteSnapshot(id: string, session: AuthSession, lang?: string) {
  const snapshot = await getSnapshot(id, session, lang);
  if (snapshot.fileUrl) await del(snapshot.fileUrl);
  await snapshot.deleteOne();
}
