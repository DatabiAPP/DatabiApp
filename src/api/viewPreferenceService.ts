import { VIEW_PREFERENCES_PATH } from '@/config/api';
import { apiFetch } from './apiClient';

export type ViewPreferenceType = 'table' | 'report';

export interface ViewPreference {
  viewType: ViewPreferenceType;
  viewKey: string;
  hiddenColumnKeys: string[];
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

export async function saveViewPreference(
  viewType: ViewPreferenceType,
  externalDbId: string,
  viewKey: string,
  hiddenColumnKeys: string[]
) {
  return apiFetch<ViewPreference>(getPreferencePath(viewType, externalDbId, viewKey), {
    method: 'PUT',
    body: JSON.stringify({ hiddenColumnKeys }),
    headers: { 'Content-Type': 'application/json' },
  });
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
