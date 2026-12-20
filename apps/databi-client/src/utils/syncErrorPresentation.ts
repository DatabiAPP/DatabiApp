import { getLocaleTexts } from '@/i18n';

export function getSyncErrorText(
  message: string | undefined,
  scope: 'table' | 'run',
  code?: string
): string {
  const { syncErrors } = getLocaleTexts().pages.dataSources.modal;
  if (code === 'SYNC_INTERRUPTED') return syncErrors.interrupted;
  if (code === 'EXTERNAL_SOURCE_TIMEOUT') return syncErrors.sourceTimeout;

  const normalizedMessage = message?.toLowerCase() ?? '';
  if (
    normalizedMessage.includes('endpoint is not active') ||
    normalizedMessage.includes('no more active endpoints')
  ) {
    return syncErrors.endpointInactive;
  }

  // Older runs may only have the HTTP client's message, without a structured code.
  const legacyStatus = /^Request failed with status code (\d{3})$/.exec(message?.trim() ?? '');
  if (legacyStatus) {
    const status = Number(legacyStatus[1]);
    if (status === 400) return syncErrors.requestRejected;
    if (status === 401 || status === 403) return syncErrors.accessDenied;
    if (status === 429) return syncErrors.rateLimited;
    if (status >= 500 && status <= 599) return syncErrors.sourceUnavailable;
  }

  return scope === 'table' ? syncErrors.tableFailed : syncErrors.runFailed;
}
