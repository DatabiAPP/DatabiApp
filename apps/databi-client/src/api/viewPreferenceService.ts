import { VIEW_PREFERENCES_PATH } from '@/config/api';
import type { ViewColumnLayout } from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import type { ReportAmountScale, ReportNumberFormat } from '@/components/reports/reportNumberFormat';

export type ViewPreferenceType = 'table' | 'report';

export interface ViewPreference extends ViewColumnLayout {
  viewType: ViewPreferenceType;
  viewKey: string;
  hasColumnVisibilityPreference: boolean;
  numberFormat?: ReportNumberFormat;
  amountScale?: ReportAmountScale;
  updatedAt?: string;
}

const getPreferencePath = (
  viewType: ViewPreferenceType,
  externalDbId: string,
  viewKey: string
) =>
  `${VIEW_PREFERENCES_PATH}/${viewType}/${encodeURIComponent(externalDbId)}/${encodeURIComponent(viewKey)}`;

export async function getViewPreference(
  viewType: ViewPreferenceType,
  externalDbId: string,
  viewKey: string,
  signal?: AbortSignal
) {
  return apiFetch<ViewPreference>(getPreferencePath(viewType, externalDbId, viewKey), { signal });
}

async function updateViewPreference(
  viewType: ViewPreferenceType,
  externalDbId: string,
  viewKey: string,
  update: ViewColumnLayout | { numberFormat: ReportNumberFormat } | { amountScale: ReportAmountScale }
) {
  return apiFetch<ViewPreference>(getPreferencePath(viewType, externalDbId, viewKey), {
    method: 'PUT',
    body: JSON.stringify(update),
    headers: { 'Content-Type': 'application/json' },
  });
}

export function saveViewPreference(
  viewType: ViewPreferenceType,
  externalDbId: string,
  viewKey: string,
  hiddenColumnKeys: string[],
  columnOrder?: string[],
) {
  return updateViewPreference(viewType, externalDbId, viewKey, { hiddenColumnKeys, columnOrder });
}

export function saveReportNumberFormat(
  externalDbId: string,
  viewKey: string,
  numberFormat: ReportNumberFormat
) {
  return updateViewPreference('report', externalDbId, viewKey, { numberFormat });
}

export function saveReportAmountScale(externalDbId: string, viewKey: string, amountScale: ReportAmountScale) {
  return updateViewPreference('report', externalDbId, viewKey, { amountScale });
}

export async function resetViewPreference(
  viewType: ViewPreferenceType,
  externalDbId: string,
  viewKey: string
) {
  await apiFetch<void>(getPreferencePath(viewType, externalDbId, viewKey), {
    method: 'DELETE',
  });
}
