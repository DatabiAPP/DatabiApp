import { getReportStrategy } from './reportRegistry.js';
import { getSnapshotFormatStrategy } from './snapshotRegistry.js';
import type { ReportExecutionResult } from './reportTypes.js';
import type { ReportArtifactFormat, SnapshotFile } from './snapshotTypes.js';

export interface ReportExport {
  body: Buffer;
  contentType: string;
  fileName: string;
  extension: string;
}

function safeFilePart(value: string) {
  return value.trim().replace(/[^a-z0-9_-]+/gi, '-').replace(/^-|-$/g, '') || 'reporte';
}

export async function generateReportFile(
  reportKey: string,
  result: ReportExecutionResult,
  format: ReportArtifactFormat,
  visibleColumns?: string[],
  lang?: string
): Promise<ReportExport> {
  const definition = getReportStrategy(reportKey, lang).definition;
  const definedColumns = definition.columns ?? [];
  const selected = visibleColumns?.length
    ? definedColumns.filter(column => visibleColumns.includes(column.key))
    : definedColumns;
  const columns = (selected.length ? selected : definedColumns).map(column => ({
    key: column.key,
    label: column.label,
  }));
  const fallbackColumns =
    columns.length > 0
      ? columns
      : Object.keys((result.data[0] ?? {}) as Record<string, unknown>).map(key => ({
          key,
          label: key,
        }));
  const strategy = getSnapshotFormatStrategy(format, lang);
  const generated: SnapshotFile = await strategy.generate({
    rows: result.data as Record<string, unknown>[],
    columns: fallbackColumns,
    fileName: `${safeFilePart(definition.name)}.${strategy.format}`,
  });
  return {
    ...generated,
    fileName: `${safeFilePart(definition.name)}.${generated.extension}`,
  };
}
