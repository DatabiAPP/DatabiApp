export type ReportTemplateSnapshotFormat = 'csv' | 'xlsx' | 'pdf';
export type ReportArtifactFormat = ReportTemplateSnapshotFormat | 'print';

export interface SnapshotExportContext {
  rows: Record<string, unknown>[];
  columns: Array<{ key: string; label: string }>;
  fileName: string;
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
