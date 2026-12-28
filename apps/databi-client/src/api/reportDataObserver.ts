'use client';

import { invalidateScopedCache } from './scopedCache';

export const REPORT_DATA_REVISION_HEADER = 'X-Databi-Report-Rev';
export const REPORT_RESULT_CACHE_PREFIX = 'report-result:';
export const REPORTS_CATALOG_CACHE_PREFIX = 'reports-catalog:';
const REPORT_DATA_CHANNEL_NAME = 'databi:report-data';

const REPORT_CACHE_PREFIXES = [
  REPORT_RESULT_CACHE_PREFIX,
  REPORTS_CATALOG_CACHE_PREFIX,
] as const;

export interface ParsedReportDataRevision {
  companyId: string;
  revision: number;
}

export interface ObservedReportDataRevisionEvent extends ParsedReportDataRevision {
  fromBroadcast: boolean;
}

const observedRevisions = new Map<string, number>();
let reportDataRevisionObserver: ((event: ObservedReportDataRevisionEvent) => void) | null = null;

export function setReportDataRevisionObserver(
  observer: ((event: ObservedReportDataRevisionEvent) => void) | null
): void {
  reportDataRevisionObserver = observer;
}

export function parseReportDataRevisionHeader(
  raw: string | null | undefined
): ParsedReportDataRevision | null {
  if (!raw) return null;
  const separator = raw.indexOf(':');
  if (separator <= 0) return null;
  const companyId = raw.slice(0, separator).trim();
  const revision = Number(raw.slice(separator + 1).trim());
  if (!companyId || !Number.isInteger(revision) || revision < 0) return null;
  return { companyId, revision };
}

export function getObservedReportRevision(companyId: string | null | undefined): number {
  if (!companyId) return 0;
  return observedRevisions.get(companyId) ?? 0;
}

export function invalidateReportDataCaches(): void {
  for (const prefix of REPORT_CACHE_PREFIXES) {
    invalidateScopedCache(prefix);
  }
}

export function clearReportDataRevisions(): void {
  observedRevisions.clear();
}

function broadcastReportDataRevision(parsed: ParsedReportDataRevision): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(REPORT_DATA_CHANNEL_NAME);
    channel.postMessage(parsed);
    channel.close();
  } catch {
    // Best-effort cross-tab invalidation; ignored when channel is unavailable.
  }
}

function recordObservedReportRevision(
  parsed: ParsedReportDataRevision,
  fromBroadcast: boolean
): void {
  const previous = observedRevisions.get(parsed.companyId);
  if (previous !== undefined && parsed.revision < previous) return;
  observedRevisions.set(parsed.companyId, parsed.revision);
  if (previous !== undefined && parsed.revision !== previous) {
    invalidateReportDataCaches();
    reportDataRevisionObserver?.({ ...parsed, fromBroadcast });
    if (!fromBroadcast) {
      broadcastReportDataRevision(parsed);
    }
  }
}

export function notifyReportDataRevisionHeader(raw: string | null | undefined): void {
  const parsed = parseReportDataRevisionHeader(raw);
  if (!parsed) return;
  recordObservedReportRevision(parsed, false);
}

export function initReportDataBroadcastListener(): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(REPORT_DATA_CHANNEL_NAME);
  } catch {
    return () => undefined;
  }
  const onMessage = (event: MessageEvent<unknown>) => {
    const payload = event.data as Partial<ParsedReportDataRevision> | null | undefined;
    if (
      payload &&
      typeof payload.companyId === 'string' &&
      payload.companyId.trim().length > 0 &&
      typeof payload.revision === 'number' &&
      Number.isInteger(payload.revision) &&
      payload.revision >= 0
    ) {
      recordObservedReportRevision(
        { companyId: payload.companyId.trim(), revision: payload.revision },
        true
      );
    }
  };
  channel.addEventListener('message', onMessage);
  return () => {
    channel.removeEventListener('message', onMessage);
    channel.close();
  };
}
