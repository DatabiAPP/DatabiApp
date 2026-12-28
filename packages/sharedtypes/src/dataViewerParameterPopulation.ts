export type DataViewerPopulationFailureCode =
  | 'validation'
  | 'unauthorized'
  | 'not_found'
  | 'conflict'
  | 'unavailable'
  | 'partial';

export interface DataViewerParameterCellUpdateRequest {
  value: unknown;
  expectedRevision?: number;
}

export interface DataViewerParameterBatchUpdateRequest {
  recordIds?: string[];
  applyToAll?: boolean;
  excludedIds?: string[];
  search?: string;
  incompleteOnly?: boolean;
  missingRequiredParameter?: string;
  value: unknown;
  recordValues?: Record<string, unknown>;
  expectedRevisions?: Record<string, number>;
}

export interface DataViewerParameterUpdateError {
  recordId?: string;
  code: DataViewerPopulationFailureCode;
  message: string;
}

export interface DataViewerParameterCellUpdateResult {
  status: 'updated' | 'rejected';
  recordId: string;
  parameterId: string;
  value?: unknown;
  error?: DataViewerParameterUpdateError;
}

export interface DataViewerParameterBatchUpdateResult {
  status: 'updated' | 'rejected' | 'partial';
  parameterId: string;
  requestedCount: number;
  updatedCount: number;
  rejectedCount: number;
  failedCount: number;
  errors: DataViewerParameterUpdateError[];
}
