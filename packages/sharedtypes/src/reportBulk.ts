export type ReportSnapshotBulkItemStatus = 'processed' | 'skipped' | 'failed';

export interface ReportSnapshotBulkItemResult {
  id: string;
  reportName?: string;
  status: ReportSnapshotBulkItemStatus;
  reason?: string;
}

export interface ReportSnapshotBulkResult {
  requested: number;
  processed: ReportSnapshotBulkItemResult[];
  skipped: ReportSnapshotBulkItemResult[];
  failed: ReportSnapshotBulkItemResult[];
}

export interface BulkReportSnapshotPayload {
  snapshotIds: string[];
}

export interface RenameVirtualParameterCategoryPayload {
  oldValue: string;
  newValue: string;
  expectedRevision: number;
}

export interface RenameVirtualParameterCategoryResult {
  parameterId: string;
  tableName: string;
  parameterName: string;
  oldValue: string;
  newValue: string;
  affectedConnections: number;
  updatedParameters: number;
  updatedRecords: number;
  updatedDefaults: number;
  updatedLogicalRules: number;
  updatedRequiredParameterRules: number;
  revision: number;
}

