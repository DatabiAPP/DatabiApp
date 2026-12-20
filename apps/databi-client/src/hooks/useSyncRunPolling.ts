'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/api/apiClient';
import {
  getCurrentSyncRun,
  getSyncHistory,
  getSyncRun,
} from '@/api/externalDbService';
import { TIMING } from '@/config/timing';
import type { SyncRunDetail } from '@ikxvxn/databi-sharedtypes';

const TERMINAL_STATUSES = new Set(['completed', 'partially_completed', 'failed']);

async function fetchLatestSyncRun(externalDbId: string): Promise<SyncRunDetail | null> {
  const current = await getCurrentSyncRun(externalDbId);
  if (current) return current;
  const history = await getSyncHistory(externalDbId, 1, 1);
  const latest = history.items[0];
  return latest ? getSyncRun(externalDbId, latest.id) : null;
}

export interface SyncRunPollingState {
  run: SyncRunDetail | null;
  loading: boolean;
  error: Error | null;
  refresh: () => Promise<SyncRunDetail | null>;
}

export function useSyncRunPolling(
  externalDbId: string | undefined,
  enabled = true,
  runId?: string,
  mutationInProgress = false
): SyncRunPollingState {
  const [run, setRun] = useState<SyncRunDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const requestIdRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!externalDbId || !enabled) {
      stopTimer();
      setRun(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    const poll = async () => {
      if (cancelled) return;
      if (document.visibilityState === 'hidden') {
        timerRef.current = window.setTimeout(poll, TIMING.SYNC_PROGRESS_RETRY_INTERVAL_MS);
        return;
      }

      const requestId = ++requestIdRef.current;
      setLoading(true);
      try {
        const nextRun = runId
          ? await getSyncRun(externalDbId, runId)
          : await fetchLatestSyncRun(externalDbId);
        if (cancelled || requestId !== requestIdRef.current) return;
        setRun(nextRun);
        setError(null);
        if (mutationInProgress || (nextRun && !TERMINAL_STATUSES.has(nextRun.status))) {
          timerRef.current = window.setTimeout(poll, TIMING.SYNC_PROGRESS_POLL_INTERVAL_MS);
        }
      } catch (caught: unknown) {
        if (cancelled || requestId !== requestIdRef.current) return;
        const nextError = caught instanceof Error ? caught : new Error(String(caught));
        setError(nextError);
        const permanent =
          caught instanceof ApiError && [401, 403, 404].includes(caught.status);
        if (!permanent) {
          timerRef.current = window.setTimeout(
            poll,
            TIMING.SYNC_PROGRESS_RETRY_INTERVAL_MS
          );
        }
      } finally {
        if (!cancelled && requestId === requestIdRef.current) setLoading(false);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      stopTimer();
      void poll();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    void poll();
    return () => {
      cancelled = true;
      requestIdRef.current += 1;
      stopTimer();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [enabled, externalDbId, mutationInProgress, runId, stopTimer]);

  const refresh = useCallback(async () => {
    if (!externalDbId) return null;
    const requestId = ++requestIdRef.current;
    setLoading(true);
    try {
      const current = await fetchLatestSyncRun(externalDbId);
      if (requestId !== requestIdRef.current) return null;
      setRun(current);
      setError(null);
      return current;
    } catch (caught: unknown) {
      const nextError = caught instanceof Error ? caught : new Error(String(caught));
      if (requestId === requestIdRef.current) setError(nextError);
      throw nextError;
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }

  }, [externalDbId]);

  return { run, loading, error, refresh };
}

export function isSyncRunTerminal(status: string | undefined): boolean {
  return status ? TERMINAL_STATUSES.has(status) : false;
}

