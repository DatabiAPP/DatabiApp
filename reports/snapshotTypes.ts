import type { ExportColumn } from './exportFormat.js';
import type { ReportAmountScale, ReportNumberFormat } from './reportNumberFormat.js';
import type { ReportSnapshotFormat, ReportSnapshotExportSection } from '@ikxvxn/databi-sharedtypes';

export type ReportTemplateSnapshotFormat = ReportSnapshotFormat;
export type ReportArtifactFormat = ReportTemplateSnapshotFormat | 'csv' | 'print';

export interface SnapshotExportContext {
  rows: Record<string, unknown>[];
  columns: ExportColumn[];
  fileName: string;
  reportName: string;
  filters: Record<string, unknown>;
  sections: ReportSnapshotExportSection[];
  numberFormat?: ReportNumberFormat;
  amountScale?: ReportAmountScale;
  amountScaleLabel?: string;
}

export interface SnapshotFile {
  body: Buffer;
  contentType: string;
  extension: string;
}

export interface SnapshotFormatStrategy {
  readonly format: ReportArtifactFormat;
  generate(context: SnapshotExportContext): Promise<SnapshotFile>;
}

export function getSnapshotExportValue(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  return JSON.stringify(value);
}
