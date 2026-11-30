import { del, get, put } from '@vercel/blob';
import { Types } from 'mongoose';
import { ReportTemplate } from '../models/reportTemplateModel.js';
import { ReportSnapshot, type IReportSnapshot } from '../models/reportSnapshotModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getBlobReadWriteToken } from '../config/runtimeConfig.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { AppError } from '../utils/appError.js';
import { executeReport, getAuthorizedReportDefinition } from './reportService.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { generateReportFile } from '../reports/exportPipeline.js';
import type { ReportNumberFormat } from '../reports/reportNumberFormat.js';
import type {
  CreateReportSnapshotPayload,
  CreateReportTemplatePayload,
  ReportSnapshotExportSection,
  ReportSnapshot as ReportSnapshotResponse,
} from '@ikxvxn/databi-sharedtypes';
import type { ReportTemplateSnapshotFormat } from '../reports/snapshotTypes.js';

type TemplateInput = Partial<CreateReportTemplatePayload>;

function objectId(value: string | undefined, message: string) {
  assertOrThrow(value && Types.ObjectId.isValid(value), 400, message);
  return new Types.ObjectId(value);
}

function assertCompanyScope(
  actualCompanyId: string,
  authorizedCompanyId: string,
  lang?: string
) {
  assertOrThrow(
    actualCompanyId === authorizedCompanyId,
    403,
    getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
  );
}

function getBlobToken(lang?: string): string {
  const token = getBlobReadWriteToken();
  assertOrThrow(token, 503, getServerTexts(lang).REPORT_STORAGE_NOT_CONFIGURED);
  return token;
}

async function getTemplateForCompany(
  id: string,
  companyId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  const template = await ReportTemplate.findById(id);
  assertOrThrow(template, 404, t.REPORT_TEMPLATE_NOT_FOUND);
  assertCompanyScope(String(template.companyId), companyId, lang);
  return template;
}

export async function createTemplate(
  input: TemplateInput,
  actorId: string,
  companyId: string,
  lang?: string
) {
  const t = getServerTexts(lang);
  assertOrThrow(input.name?.trim(), 400, t.ERR_REQUIRED_FIELD('name'));
  assertOrThrow(input.reportKey, 400, t.ERR_REQUIRED_FIELD('reportKey'));
  const externalDbId = objectId(input.externalDbId, t.ERR_EXTERNAL_DB_ID_INVALID);
  const externalDb = (await ExternalDb.findById(externalDbId)
    .select('companyId')
    .lean()
    .exec()) as { companyId: Types.ObjectId } | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  assertCompanyScope(String(externalDb.companyId), companyId, lang);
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
    createdBy: new Types.ObjectId(actorId),
  });
}

export async function listTemplates(companyId: string) {
  return ReportTemplate.find({ companyId })
    .select('-visibleColumns')
    .sort({ updatedAt: -1 })
    .lean()
    .exec();
}

export async function getTemplate(
  id: string,
  companyId: string,
  lang?: string
) {
  return getTemplateForCompany(id, companyId, lang);
}

export async function updateTemplate(
  id: string,
  input: TemplateInput,
  companyId: string,
  lang?: string
) {
  const template = await getTemplateForCompany(id, companyId, lang);
  if (input.externalDbId && input.externalDbId !== String(template.externalDbId)) {
    const externalDb = (await ExternalDb.findById(input.externalDbId)
      .select('companyId')
      .lean()
      .exec()) as { companyId: Types.ObjectId } | null;
    assertOrThrow(
      externalDb && String(externalDb.companyId) === String(template.companyId),
      403,
      getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
    );
    assertCompanyScope(String(externalDb.companyId), companyId, lang);
    template.externalDbId = objectId(
      input.externalDbId,
      getServerTexts(lang).ERR_EXTERNAL_DB_ID_INVALID
    );
  }
  if (input.name !== undefined) template.name = input.name.trim();
  if (input.module !== undefined) template.module = input.module.trim();
  if (input.reportKey !== undefined) template.reportKey = input.reportKey;
  if (input.filters !== undefined) template.filters = input.filters;
  return template.save();
}

export async function deleteTemplate(
  id: string,
  companyId: string,
  lang?: string
) {
  const template = await getTemplateForCompany(id, companyId, lang);
  const snapshots = await ReportSnapshot.find({ templateId: template._id }).select('fileUrl');
  for (const snapshot of snapshots) {
    if (snapshot.fileUrl) await del(snapshot.fileUrl, { token: getBlobToken(lang) });
    await snapshot.deleteOne();
  }
  await template.deleteOne();
}

export async function createSnapshot(
  input: Omit<CreateReportSnapshotPayload, 'format' | 'rows' | 'columns' | 'sections'> & {
    exportRows?: ReportSnapshotExportSection['rows'];
    exportColumns?: ReportSnapshotExportSection['columns'];
    exportSections?: ReportSnapshotExportSection[];
    numberFormat?: ReportNumberFormat;
  },
  format: ReportTemplateSnapshotFormat,
  actorId: string,
  authorizedCompanyId: string,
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
    const template = await getTemplateForCompany(input.templateId, authorizedCompanyId, lang);
    assertOrThrow(
      (!input.externalDbId || input.externalDbId === String(template.externalDbId)) &&
        (!input.reportKey || input.reportKey === template.reportKey),
      400,
      texts.AUTHORIZATION_INVALID_INPUT
    );
    companyId = template.companyId;
    reportKey = template.reportKey;
    externalDbId = template.externalDbId;
    reportName = input.reportName?.trim() || template.name;
    filters = template.filters;
    visibleColumns = [];
  } else {
    const requestedReportKey = input.reportKey?.trim();
    assertOrThrow(requestedReportKey, 400, texts.ERR_REQUIRED_FIELD('reportKey'));
    externalDbId = objectId(input.externalDbId, texts.ERR_EXTERNAL_DB_ID_INVALID);
    const externalDb = (await ExternalDb.findById(externalDbId)
      .select('companyId')
      .lean()
      .exec()) as {
      companyId: Types.ObjectId;
    } | null;
    assertOrThrow(externalDb, 404, texts.REPORT_EXTERNAL_DB_NOT_FOUND);
    assertCompanyScope(String(externalDb.companyId), authorizedCompanyId, lang);
    companyId = externalDb.companyId;
    reportKey = requestedReportKey;
    reportName = input.reportName?.trim() || reportKey;
    filters = input.filters ?? {};
    visibleColumns = input.visibleColumns ?? [];
  }

  getBlobToken(lang);
  return ReportSnapshot.create({
    companyId,
    ...(input.templateId ? { templateId: new Types.ObjectId(input.templateId) } : {}),
    requestedBy: new Types.ObjectId(actorId),
    reportKey,
    externalDbId,
    reportName,
    filters,
    visibleColumns,
    exportRows: input.exportSections !== undefined ? undefined : input.exportRows,
    exportColumns: input.exportSections !== undefined ? undefined : input.exportColumns,
    exportSections: input.exportSections,
    numberFormat: input.numberFormat,
    format,
    status: 'pending',
  });
}

export async function processSnapshot(snapshotId: string, lang?: string) {
  const texts = getServerTexts(lang);
  const snapshot = await ReportSnapshot.findById(snapshotId);
  assertOrThrow(snapshot, 404, texts.REPORT_SNAPSHOT_NOT_FOUND);
  if (snapshot.status !== 'pending') return snapshot;
  try {
    const token = getBlobToken(lang);
    let reportKey = snapshot.reportKey;
    let externalDbId = snapshot.externalDbId;
    let filters = snapshot.filters;
    let visibleColumns = snapshot.visibleColumns;
    const exportRows = snapshot.exportRows;
    const exportSections = snapshot.exportSections;
    const exportColumns = snapshot.exportColumns ?? exportSections?.[0]?.columns;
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
      visibleColumns = [];
    }
    assertOrThrow(reportKey && externalDbId, 500, texts.REPORT_TEMPLATE_NOT_FOUND);

    const result =
      exportSections !== undefined || (exportRows !== undefined && exportColumns !== undefined)
        ? {
            report: reportKey,
            filters,
            data: exportRows ?? exportSections?.flatMap(section => section.rows) ?? [],
          }
        : await executeReport(
            reportKey,
            String(externalDbId),
            String(snapshot.requestedBy),
            filters,
            lang,
            { paginate: false }
          );
    const definition = await getAuthorizedReportDefinition(
      reportKey,
      String(externalDbId),
      String(snapshot.requestedBy),
      lang
    );
    const file = await generateReportFile(
      definition,
      result,
      snapshot.format,
      visibleColumns,
      snapshot.reportName,
      lang,
      exportColumns,
      exportSections,
      snapshot.numberFormat
    );
    const pathname = `report-snapshots/${snapshot.companyId}/${snapshot.id}/${file.fileName}`;
    const blob = await put(pathname, file.body, {
      access: 'private',
      addRandomSuffix: false,
      contentType: file.contentType,
      token,
    });
    snapshot.status = 'completed';
    snapshot.fileUrl = blob.url;
    snapshot.blobPathname = blob.pathname;
    snapshot.fileName = file.fileName;
    snapshot.fileSize = file.body.byteLength;
    snapshot.generatedAt = new Date();
    snapshot.errorMessage = undefined;
  } catch (error) {
    snapshot.status = 'failed';
    snapshot.errorMessage =
      error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message.slice(0, 1000)
        : texts.REPORT_SNAPSHOT_GENERATION_FAILED;
  }
  snapshot.exportRows = undefined;
  snapshot.exportColumns = undefined;
  snapshot.exportSections = undefined;
  await snapshot.save();
  return snapshot;
}

export function snapshotResponse(
  snapshot: Pick<
    IReportSnapshot,
    | '_id'
    | 'templateId'
    | 'companyId'
    | 'requestedBy'
    | 'reportKey'
    | 'externalDbId'
    | 'reportName'
    | 'filters'
    | 'visibleColumns'
    | 'format'
    | 'status'
    | 'fileName'
    | 'fileSize'
    | 'generatedAt'
    | 'errorMessage'
    | 'createdAt'
    | 'updatedAt'
  >
): ReportSnapshotResponse {
  return {
    id: String(snapshot._id),
    templateId: snapshot.templateId ? String(snapshot.templateId) : undefined,
    companyId: String(snapshot.companyId),
    requestedBy: String(snapshot.requestedBy),
    reportKey: snapshot.reportKey,
    externalDbId: String(snapshot.externalDbId),
    reportName: snapshot.reportName ?? snapshot.reportKey,
    filters: snapshot.filters,
    visibleColumns: snapshot.visibleColumns,
    format: snapshot.format,
    status: snapshot.status,
    fileName: snapshot.fileName,
    fileSize: snapshot.fileSize,
    generatedAt: snapshot.generatedAt?.toISOString(),
    errorMessage: snapshot.errorMessage,
    createdAt: snapshot.createdAt.toISOString(),
    updatedAt: snapshot.updatedAt.toISOString(),
  };
}

export async function listSnapshots(companyId: string) {
  const snapshots = await ReportSnapshot.find({ companyId })
    .select('-fileUrl -blobPathname -exportRows -exportColumns -exportSections')
    .sort({ createdAt: -1 })
    .lean()
    .exec();
  return snapshots.map(snapshotResponse);
}

export async function getSnapshot(
  id: string,
  companyId: string,
  lang?: string
) {
  const snapshot = await ReportSnapshot.findById(id);
  assertOrThrow(snapshot, 404, getServerTexts(lang).REPORT_SNAPSHOT_NOT_FOUND);
  assertCompanyScope(String(snapshot.companyId), companyId, lang);
  return snapshot;
}

export async function deleteSnapshot(
  id: string,
  companyId: string,
  lang?: string
) {
  const snapshot = await getSnapshot(id, companyId, lang);
  if (snapshot.fileUrl) await del(snapshot.fileUrl, { token: getBlobToken(lang) });
  await snapshot.deleteOne();
}

export async function getSnapshotFile(
  id: string,
  companyId: string,
  lang?: string
) {
  const snapshot = await getSnapshot(id, companyId, lang);
  const texts = getServerTexts(lang);
  assertOrThrow(
    snapshot.status === 'completed' && (snapshot.blobPathname || snapshot.fileUrl),
    409,
    snapshot.status === 'failed'
      ? texts.REPORT_SNAPSHOT_GENERATION_FAILED
      : texts.REPORT_SNAPSHOT_NOT_READY
  );
  const blob = await get(snapshot.blobPathname || snapshot.fileUrl!, {
    access: 'private',
    token: getBlobToken(lang),
  }).catch(cause => {
    throw new AppError(texts.REPORT_SNAPSHOT_DOWNLOAD_FAILED, 502, { cause });
  });
  assertOrThrow(blob?.statusCode === 200, 502, texts.REPORT_SNAPSHOT_DOWNLOAD_FAILED);
  return {
    stream: blob.stream,
    contentType: blob.blob.contentType,
    fileName: snapshot.fileName ?? `${snapshot.reportName}.${snapshot.format}`,
  };
}
