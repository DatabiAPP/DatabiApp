import { isDeepStrictEqual } from 'node:util';
import { Buffer } from 'node:buffer';
import { Readable } from 'node:stream';
import { del, get, put } from '@vercel/blob';
import { Types } from 'mongoose';
import { ReportTemplate, type IReportTemplate } from '../models/reportTemplateModel.js';
import { ReportSnapshot, type IReportSnapshot } from '../models/reportSnapshotModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getBlobReadWriteToken } from '../config/runtimeConfig.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { AppError } from '../utils/appError.js';
import { executeReport, getAuthorizedReportDefinition } from './reportService.js';
import { validateReportOptionFilters } from '../reports/reportQuery.js';
import { escapeRegex } from '../utils/regexUtils.js';
import { getReportStrategy } from '../reports/reportRegistry.js';
import { generateReportFile } from '../reports/exportPipeline.js';
import { getReportTexts } from '@ikxvxn/databi-sharedtypes';
import type { ReportAmountScale, ReportNumberFormat } from '../reports/reportNumberFormat.js';
import type {
  CreateReportSnapshotPayload,
  LogChange,
  CreateReportTemplatePayload,
  ReportSnapshotExportSection,
  ReportSnapshot as ReportSnapshotResponse,
} from '@ikxvxn/databi-sharedtypes';
import type { ReportTemplateSnapshotFormat } from '../reports/snapshotTypes.js';
import type { CompanyLogInput } from './logService.js';
import { recordCommittedCompanyLog, withCompanyLogAfterCommit } from './logService.js';
import { omitPaginationFromReportFilters } from '../utils/logSafety.js';
import { sendMail } from '../utils/mailer.js';
import { createZipArchive } from '../utils/zipArchive.js';
import type {
  BulkReportSnapshotPayload,
  ReportSnapshotBulkItemResult,
  ReportSnapshotBulkResult,
} from '@ikxvxn/databi-sharedtypes';

type TemplateInput = Partial<CreateReportTemplatePayload>;
const MAX_BULK_SNAPSHOT_IDS = 100;
const MAX_BULK_FILE_BYTES = 50 * 1024 * 1024;
const MAX_EMAIL_ATTACHMENT_BYTES = 25 * 1024 * 1024;

function reportActivityContext(source: {
  _id: unknown;
  name: string;
  typeOfOrigin: string;
}, reportKey: string, lang?: string) {
  getReportStrategy(reportKey, source.typeOfOrigin, lang);
  const reportName = getReportTexts(lang).reportAliases[reportKey]?.name ?? reportKey;
  return {
    dataSource: {
      type: 'data_source',
      id: String(source._id),
      label: source.name,
    },
    report: {
      type: 'report',
      id: reportKey,
      label: reportName,
    },
  };
}

async function getReportActivityContext(
  externalDbId: string,
  companyId: string,
  reportKey: string,
  lang?: string
) {
  const source = await ExternalDb.findOne({ _id: externalDbId, companyId })
    .select('_id name typeOfOrigin')
    .lean<{ _id: unknown; name: string; typeOfOrigin: string } | null>()
    .exec();
  assertOrThrow(source, 404, getServerTexts(lang).REPORT_EXTERNAL_DB_NOT_FOUND);
  return reportActivityContext(source, reportKey, lang);
}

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
  const externalDb = await ExternalDb.findById(externalDbId)
    .select('_id companyId name typeOfOrigin')
    .lean<{ _id: unknown; companyId: Types.ObjectId; name: string; typeOfOrigin: string } | null>()
    .exec();
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  assertCompanyScope(String(externalDb.companyId), companyId, lang);
  const context = reportActivityContext(externalDb, input.reportKey, lang);
  const duplicateName = await ReportTemplate.exists({
    companyId: externalDb.companyId,
    name: { $regex: `^${escapeRegex(input.name!.trim())}$`, $options: 'i' },
  });
  assertOrThrow(!duplicateName, 409, t.REPORT_TEMPLATE_NAME_ALREADY_EXISTS);
  const result = await withCompanyLogAfterCommit<IReportTemplate>(
    template => ({
      companyId,
      category: 'reports',
      actionCode: 'report_template.created',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'report_template', id: String(template._id), label: template.name },
      context,
      changes: [
        { id: 'name', field: 'name', after: template.name },
        { id: 'module', field: 'module', after: template.module },
        { id: 'reportKey', field: 'reportKey', after: template.reportKey },
        { id: 'filterCount', field: 'filterCount', after: Object.keys(template.filters ?? {}).length },
      ],
    }),
    async session => {
      const [template] = await ReportTemplate.create([{
        companyId: externalDb.companyId,
        externalDbId,
        name: input.name!.trim(),
        module: input.module?.trim() || 'reports',
        reportKey: input.reportKey,
        filters: omitPaginationFromReportFilters(input.filters ?? {}),
        createdBy: new Types.ObjectId(actorId),
      }], { session });
      return template;
    }
  );
  return result;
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
  actorId: string,
  lang?: string
) {
  const previous = await getTemplateForCompany(id, companyId, lang);
  if (input.externalDbId && input.externalDbId !== String(previous.externalDbId)) {
    const externalDb = (await ExternalDb.findById(input.externalDbId)
      .select('companyId')
      .lean()
      .exec()) as { companyId: Types.ObjectId } | null;
    assertOrThrow(
      externalDb && String(externalDb.companyId) === String(previous.companyId),
      403,
      getServerTexts(lang).ERR_COMPANY_ACCESS_DENIED
    );
    assertCompanyScope(String(externalDb.companyId), companyId, lang);
  }
  const context = await getReportActivityContext(
    input.externalDbId ?? String(previous.externalDbId),
    companyId,
    input.reportKey ?? previous.reportKey,
    lang
  );
  const { template } = await withCompanyLogAfterCommit<{ template: IReportTemplate; changes: LogChange[] }>(
    ({ template, changes }) => changes.length ? {
      companyId,
      category: 'reports',
      actionCode: 'report_template.updated',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'report_template', id, label: template.name },
      context,
      changes,
    } : null,
    async session => {
      const template = await ReportTemplate.findById(id).session(session).exec();
      assertOrThrow(template, 404, getServerTexts(lang).REPORT_TEMPLATE_NOT_FOUND);
      assertCompanyScope(String(template.companyId), companyId, lang);
      const before = template.toObject();
      if (input.externalDbId !== undefined) template.externalDbId = objectId(input.externalDbId, getServerTexts(lang).ERR_EXTERNAL_DB_ID_INVALID);
      if (input.name !== undefined) template.name = input.name.trim();
      if (input.module !== undefined) template.module = input.module.trim();
      if (input.reportKey !== undefined) template.reportKey = input.reportKey;
      if (input.filters !== undefined) {
        template.filters = omitPaginationFromReportFilters(input.filters);
      }
      const changes: LogChange[] = [];
      for (const field of ['name', 'module', 'reportKey', 'externalDbId'] as const) {
        if (String(before[field]) !== String(template[field])) {
          changes.push({ id: field, field, before: String(before[field]), after: String(template[field]) });
        }
      }
      if (!isDeepStrictEqual(before.filters, template.filters)) {
        changes.push({ id: 'filterCount', field: 'filterCount', before: Object.keys(before.filters ?? {}).length, after: Object.keys(template.filters ?? {}).length });
      }
      if (changes.length) await template.save({ session });
      return { template, changes };
    }
  );
  return template;
}

export async function deleteTemplate(
  id: string,
  companyId: string,
  actorId: string,
  lang?: string
) {
  const template = await getTemplateForCompany(id, companyId, lang);
  const source = await ExternalDb.findOne({ _id: template.externalDbId, companyId })
    .select('_id name typeOfOrigin')
    .lean<{ _id: unknown; name: string; typeOfOrigin: string } | null>()
    .exec();
  const context = source
    ? reportActivityContext(source, template.reportKey, lang)
    : {
        dataSource: { type: 'data_source' as const, id: String(template.externalDbId) },
        report: {
          type: 'report' as const,
          id: template.reportKey,
          label: getReportTexts(lang).reportAliases[template.reportKey]?.name ?? template.reportKey,
        },
      };
  const snapshots = await ReportSnapshot.find({ templateId: template._id, companyId }).select('_id');
  for (const snapshot of snapshots) {
    await deleteSnapshot(String(snapshot._id), companyId, lang, actorId);
  }
  await withCompanyLogAfterCommit(
    {
      companyId,
      category: 'reports',
      actionCode: 'report_template.deleted',
      result: 'success',
      actor: { type: 'user', id: actorId },
      entity: { type: 'report_template', id, label: template.name },
      context,
      changes: [
        { id: 'name', field: 'name', before: template.name },
        { id: 'module', field: 'module', before: template.module },
        { id: 'reportKey', field: 'reportKey', before: template.reportKey },
      ],
    },
    async session => { await ReportTemplate.deleteOne({ _id: template._id }, { session }).exec(); }
  );
}

function snapshotLog(snapshot: IReportSnapshot, action: string, actorId?: string): CompanyLogInput {
  return {
    companyId: String(snapshot.companyId),
    category: 'reports',
    actionCode: `report_snapshot.${action}`,
    result: action === 'failed' ? 'failure' : 'success',
    actor: actorId ? { type: 'user', id: actorId } : { type: 'system' },
    entity: {
      type: 'report_snapshot',
      id: String(snapshot._id),
      label: snapshot.reportName ?? snapshot.reportKey,
    },
  };
}

export function snapshotAccessLog(
  snapshot: IReportSnapshot,
  action: 'previewed' | 'downloaded' | 'emailed',
  actorId: string,
  correlationId?: string
): CompanyLogInput {
  return {
    companyId: String(snapshot.companyId),
    category: 'advanced_activity',
    actionCode: `report_snapshot.${action}`,
    result: 'success',
    actor: { type: 'user', id: actorId },
    entity: {
      type: 'report_snapshot',
      id: String(snapshot._id),
      label: snapshot.reportName ?? snapshot.reportKey,
    },
    context: {
      dataSource: { type: 'data_source', id: String(snapshot.externalDbId) },
      report: { type: 'report', id: snapshot.reportKey },
    },
    changes: [
      { id: 'filters', field: 'filters', after: omitPaginationFromReportFilters(snapshot.filters) },
      { id: 'visibleColumns', field: 'visibleColumns', after: snapshot.visibleColumns },
    ],
    correlationId,
  };
}

function snapshotExportLog(snapshot: IReportSnapshot): CompanyLogInput {
  const result = snapshot.status === 'failed' ? 'failure' : 'success';
  return {
    companyId: String(snapshot.companyId),
    category: 'advanced_activity',
    actionCode: result === 'success' ? 'report.export.completed' : 'report.export.failed',
    result,
    actor: { type: 'user', id: String(snapshot.requestedBy) },
    entity: {
      type: 'report',
      id: snapshot.reportKey,
      label: snapshot.reportName ?? snapshot.reportKey,
    },
    context: {
      dataSource: { type: 'data_source', id: String(snapshot.externalDbId) },
      report: { type: 'report', id: snapshot.reportKey },
    },
    changes: [
      { id: 'filters', field: 'filters', after: omitPaginationFromReportFilters(snapshot.filters) },
      { id: 'visibleColumns', field: 'visibleColumns', after: snapshot.visibleColumns },
    ],
  };
}

export async function createSnapshot(
  input: Omit<CreateReportSnapshotPayload, 'format' | 'rows' | 'columns' | 'sections'> & {
    exportRows?: ReportSnapshotExportSection['rows'];
    exportColumns?: ReportSnapshotExportSection['columns'];
    exportSections?: ReportSnapshotExportSection[];
    numberFormat?: ReportNumberFormat;
    amountScale?: ReportAmountScale;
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
    filters = omitPaginationFromReportFilters(input.filters ?? {});
    visibleColumns = input.visibleColumns ?? [];
  }

  if (filters.optionFilters !== undefined) {
    assertOrThrow(
      input.exportSections === undefined && input.exportRows === undefined,
      400,
      texts.REPORT_FILTER_INVALID
    );
    const definition = await getAuthorizedReportDefinition(
      reportKey, String(externalDbId), actorId, lang, { authorizedCompanyId }
    );
    validateReportOptionFilters(filters.optionFilters, definition, lang);
  }
  getBlobToken(lang);
  return withCompanyLogAfterCommit<IReportSnapshot>(
    snapshot => snapshotLog(snapshot, 'created', actorId),
    async session => {
      const [snapshot] = await ReportSnapshot.create([{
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
        amountScale: input.amountScale,
        format,
        status: 'pending',
      }], { session });
      return snapshot;
    }
  );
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
      snapshot.numberFormat,
      snapshot.amountScale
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
  const savedSnapshot = await withCompanyLogAfterCommit(
    snapshotLog(snapshot, snapshot.status, String(snapshot.requestedBy)),
    session => snapshot.save({ session })
  );
  await recordCommittedCompanyLog(snapshotExportLog(savedSnapshot));
  return savedSnapshot;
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
  lang?: string,
  actorId?: string
) {
  const snapshot = await getSnapshot(id, companyId, lang);
  if (snapshot.fileUrl || snapshot.blobPathname) {
    await del(snapshot.blobPathname || snapshot.fileUrl!, { token: getBlobToken(lang) });
  }
  await withCompanyLogAfterCommit<boolean>(
    deleted => deleted ? snapshotLog(snapshot, 'deleted', actorId) : null,
    async session => (await ReportSnapshot.deleteOne({ _id: snapshot._id, companyId }, { session })).deletedCount === 1
  );
}

function validateBulkSnapshotIds(payload: BulkReportSnapshotPayload): string[] {
  const ids = [...new Set(payload.snapshotIds)];
  assertOrThrow(
    ids.length > 0 && ids.length <= MAX_BULK_SNAPSHOT_IDS,
    400,
    'Seleccione entre 1 y 100 archivos de reporte'
  );
  ids.forEach(id => objectId(id, 'Identificador de archivo de reporte inválido'));
  return ids;
}

function bulkResult(requested: number): ReportSnapshotBulkResult {
  return { requested, processed: [], skipped: [], failed: [] };
}

function resultItem(
  id: string,
  status: ReportSnapshotBulkItemResult['status'],
  reason?: string,
  reportName?: string
): ReportSnapshotBulkItemResult {
  return {
    id,
    ...(reportName ? { reportName } : {}),
    status,
    ...(reason ? { reason } : {}),
  };
}

async function streamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of Readable.fromWeb(stream)) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function uniqueFileName(fileName: string, used: Set<string>): string {
  const dot = fileName.lastIndexOf('.');
  const base = dot > 0 ? fileName.slice(0, dot) : fileName;
  const extension = dot > 0 ? fileName.slice(dot) : '';
  let candidate = fileName;
  let suffix = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${suffix}${extension}`;
    suffix += 1;
  }
  used.add(candidate);
  return candidate;
}

async function collectCompletedSnapshotFiles(
  payload: BulkReportSnapshotPayload,
  companyId: string,
  lang: string | undefined,
  maxBytes: number
) {
  const ids = validateBulkSnapshotIds(payload);
  const snapshots = await ReportSnapshot.find({ _id: { $in: ids }, companyId }).exec();
  const byId = new Map(snapshots.map(snapshot => [String(snapshot._id), snapshot]));
  const result = bulkResult(ids.length);
  const files: Array<{ name: string; content: Buffer; snapshot: IReportSnapshot }> = [];
  const usedNames = new Set<string>();
  let totalBytes = 0;
  const texts = getServerTexts(lang);

  for (const id of ids) {
    const snapshot = byId.get(id);
    if (!snapshot) {
      result.failed.push(resultItem(id, 'failed', texts.REPORT_SNAPSHOT_NOT_FOUND));
      continue;
    }
    if (snapshot.status !== 'completed') {
      result.skipped.push(
        resultItem(
          id,
          'skipped',
          snapshot.status === 'failed'
            ? texts.REPORT_SNAPSHOT_GENERATION_FAILED
            : texts.REPORT_SNAPSHOT_NOT_READY,
          snapshot.reportName
        )
      );
      continue;
    }
    try {
      const file = await getSnapshotFile(id, companyId, lang);
      const content = await streamToBuffer(file.stream);
      if (totalBytes + content.byteLength > maxBytes) {
        result.skipped.push(
          resultItem(id, 'skipped', texts.REPORT_SNAPSHOT_BULK_SIZE_LIMIT, snapshot.reportName)
        );
        continue;
      }
      totalBytes += content.byteLength;
      files.push({
        name: uniqueFileName(file.fileName, usedNames),
        content,
        snapshot,
      });
      result.processed.push(resultItem(id, 'processed', undefined, snapshot.reportName));
    } catch {
      result.skipped.push(
        resultItem(id, 'skipped', texts.REPORT_SNAPSHOT_DOWNLOAD_FAILED, snapshot.reportName)
      );
    }
  }
  return { ids, result, files };
}

export async function bulkDownloadSnapshots(
  payload: BulkReportSnapshotPayload,
  companyId: string,
  actorId: string,
  lang?: string
) {
  const collected = await collectCompletedSnapshotFiles(payload, companyId, lang, MAX_BULK_FILE_BYTES);
  assertOrThrow(
    collected.files.length > 0,
    409,
    getServerTexts(lang).REPORT_SNAPSHOT_NO_DOWNLOADABLE_FILES
  );
  for (const item of collected.files) {
    await recordCommittedCompanyLog(snapshotAccessLog(item.snapshot, 'downloaded', actorId));
  }
  const archive = createZipArchive([
    ...collected.files.map(file => ({ name: file.name, content: file.content })),
    {
      name: '_databi/bulk-result.json',
      content: Buffer.from(JSON.stringify(collected.result), 'utf8'),
    },
  ]);
  return { archive, result: collected.result };
}

export async function bulkDeleteSnapshots(
  payload: BulkReportSnapshotPayload,
  companyId: string,
  actorId: string,
  lang?: string
): Promise<ReportSnapshotBulkResult> {
  const ids = validateBulkSnapshotIds(payload);
  const result = bulkResult(ids.length);
  for (const id of ids) {
    try {
      const snapshot = await getSnapshot(id, companyId, lang);
      await deleteSnapshot(id, companyId, lang, actorId);
      result.processed.push(resultItem(id, 'processed', undefined, snapshot.reportName));
    } catch (error: unknown) {
      result.failed.push(
        resultItem(
          id,
          'failed',
          error instanceof AppError
            ? error.message
            : getServerTexts(lang).REPORT_SNAPSHOT_DELETE_FAILED
        )
      );
    }
  }
  return result;
}

export async function emailSnapshots(
  payload: BulkReportSnapshotPayload,
  companyId: string,
  actorId: string,
  recipient: string,
  lang?: string
): Promise<ReportSnapshotBulkResult> {
  const collected = await collectCompletedSnapshotFiles(
    payload,
    companyId,
    lang,
    MAX_EMAIL_ATTACHMENT_BYTES
  );
  assertOrThrow(
    collected.files.length > 0,
    409,
    getServerTexts(lang).REPORT_SNAPSHOT_NO_EMAIL_FILES
  );
  await sendMail({
    to: recipient,
    subject: getServerTexts(lang).REPORT_SNAPSHOT_EMAIL_SUBJECT,
    text: getServerTexts(lang).REPORT_SNAPSHOT_EMAIL_TEXT,
    html: `<p>${getServerTexts(lang).REPORT_SNAPSHOT_EMAIL_TEXT}</p>`,
    attachments: collected.files.map(file => ({ filename: file.name, content: file.content })),
  });
  for (const item of collected.files) {
    await recordCommittedCompanyLog(snapshotAccessLog(item.snapshot, 'emailed', actorId));
  }
  return collected.result;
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
