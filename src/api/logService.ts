import type {
  LogCategory,
  LogChangePage,
  LogDetailResponse,
  LogListQuery,
  LogListResponse,
  LogRetentionSettings,
  LogRetentionUpdate,
  LogRestoreMode,
  LogRestorePreview,
  LogRestoreResult,
  LogViewedRow,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import { buildQueryString } from '@/lib/utils';

export function getLogs(
  input: LogListQuery & { category?: LogCategory; actionCode?: string; search?: string },
  signal?: AbortSignal
) {
  return apiFetch<ActivityLogListResponse>(`/logs?${buildQueryString({ ...input })}`, { signal });
}

/** Local compatibility shape until the matching SharedTypes package is released. */
export type ActivityLogListResponse = LogListResponse & {
  details?: Record<string, LogDetailResponse>;
};

export function getLogDetail(companyId: string, id: string, signal?: AbortSignal) {
  return apiFetch<LogDetailResponse>(
    `/logs/${encodeURIComponent(id)}?${buildQueryString({ companyId })}`,
    { signal }
  );
}

export function getViewedRow(companyId: string, id: string, signal?: AbortSignal) {
  return apiFetch<LogViewedRow>(
    `/logs/${encodeURIComponent(id)}/viewed-row?${buildQueryString({ companyId })}`,
    { signal }
  );
}

export function getLogChanges(
  companyId: string,
  id: string,
  page: number,
  pageSize: number,
  signal?: AbortSignal
) {
  return apiFetch<LogChangePage>(
    `/logs/${encodeURIComponent(id)}/changes?${buildQueryString({ companyId, page, pageSize })}`,
    { signal }
  );
}

export function getLogRetention(companyId: string, signal?: AbortSignal) {
  return apiFetch<LogRetentionSettings>(
    `/logs/retention?${buildQueryString({ companyId })}`,
    { signal }
  );
}

export function updateLogRetention(input: LogRetentionUpdate) {
  return apiFetch<LogRetentionSettings>('/logs/retention', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function previewLogRestore(companyId: string, id: string, signal?: AbortSignal) {
  return apiFetch<LogRestorePreview>(
    `/logs/${encodeURIComponent(id)}/restore-preview?${buildQueryString({ companyId })}`,
    { method: 'POST', signal }
  );
}

export function confirmLogRestore(
  companyId: string,
  id: string,
  previewId: string,
  mode: LogRestoreMode
) {
  return apiFetch<LogRestoreResult>(`/logs/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify({ companyId, previewId, mode }),
  });
}
