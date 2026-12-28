'use client';

import { invalidateScopedCache } from './scopedCache';

export const AUTHZ_REVISION_HEADER = 'X-Databi-Authz-Rev';
export const ACTIVE_COMPANY_HEADER = 'X-Company-Id';
const AUTHZ_CHANNEL_NAME = 'databi:authz';

const AUTHZ_CACHE_PREFIXES = [
  'company-permissions:',
  'account-capabilities:',
  'company-roles:',
  'delegable-permissions:',
  'authorization-policy:',
  'companies:',
] as const;

export interface ParsedAuthzRevision {
  organizationId: string;
  revision: number;
}

type RevisionObserver = (event: ParsedAuthzRevision & { fromBroadcast: boolean }) => void;
type ForbiddenObserver = () => void;

let activeCompanyIdGetter: (() => string | null) | null = null;
let revisionObserver: RevisionObserver | null = null;
let forbiddenObserver: ForbiddenObserver | null = null;

export function setActiveCompanyIdGetter(getter: (() => string | null) | null): void {
  activeCompanyIdGetter = getter;
}

export function setAuthzRevisionObserver(observer: RevisionObserver | null): void {
  revisionObserver = observer;
}

export function setAuthzForbiddenObserver(observer: ForbiddenObserver | null): void {
  forbiddenObserver = observer;
}

export function getActiveCompanyHeaderValue(): string | null {
  if (typeof window === 'undefined') return null;
  const fromStore = activeCompanyIdGetter?.();
  if (fromStore?.trim()) return fromStore.trim();
  return null;
}

export function parseAuthzRevisionHeader(raw: string | null | undefined): ParsedAuthzRevision | null {
  if (!raw) return null;
  const separator = raw.indexOf(':');
  if (separator <= 0) return null;
  const organizationId = raw.slice(0, separator).trim();
  const revision = Number(raw.slice(separator + 1).trim());
  if (!organizationId || !Number.isInteger(revision) || revision < 1) return null;
  return { organizationId, revision };
}

export function invalidateAuthzScopedCaches(): void {
  for (const prefix of AUTHZ_CACHE_PREFIXES) {
    invalidateScopedCache(prefix);
  }
}

export function broadcastAuthzRevision(parsed: ParsedAuthzRevision): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(AUTHZ_CHANNEL_NAME);
    channel.postMessage(parsed);
    channel.close();
  } catch {
    // Best-effort cross-tab invalidation; ignored when channel is unavailable.
  }
}

export function notifyAuthzRevisionHeader(raw: string | null | undefined): void {
  const parsed = parseAuthzRevisionHeader(raw);
  if (!parsed) return;
  revisionObserver?.({ ...parsed, fromBroadcast: false });
}

export function notifyAuthzForbidden(): void {
  invalidateAuthzScopedCaches();
  forbiddenObserver?.();
}

export function initAuthzBroadcastListener(): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  let channel: BroadcastChannel;
  try {
    channel = new BroadcastChannel(AUTHZ_CHANNEL_NAME);
  } catch {
    return () => undefined;
  }
  const onMessage = (event: MessageEvent<unknown>) => {
    const payload = event.data as Partial<ParsedAuthzRevision> | null | undefined;
    if (
      payload &&
      typeof payload.organizationId === 'string' &&
      typeof payload.revision === 'number' &&
      Number.isInteger(payload.revision) &&
      payload.revision >= 1
    ) {
      revisionObserver?.({
        organizationId: payload.organizationId,
        revision: payload.revision,
        fromBroadcast: true,
      });
    }
  };
  channel.addEventListener('message', onMessage);
  return () => {
    channel.removeEventListener('message', onMessage);
    channel.close();
  };
}
