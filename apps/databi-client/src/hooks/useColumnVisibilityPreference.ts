'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import { getLocaleTexts } from '@/i18n';
import {
  getViewPreference,
  resetViewPreference,
  saveReportNumberFormat,
  saveReportAmountScale,
  saveViewPreference,
  type ViewPreferenceType,
} from '@/api/viewPreferenceService';
import type { ReportAmountScale, ReportNumberFormat } from '@/components/reports/reportNumberFormat';

const SAVE_DEBOUNCE_MS = 400;

interface Scope {
  viewType: ViewPreferenceType;
  externalDbId: string;
  viewKey: string;
}

interface PendingSave {
  timer: ReturnType<typeof setTimeout>;
  viewType: ViewPreferenceType;
  externalDbId: string;
  viewKey: string;
  hiddenColumnKeys: string[];
}

interface ScopedPreference<T> {
  scopeKey: string;
  value: T;
}

interface PreferenceQueue<T> {
  latest: T;
  confirmed: T;
  revision: number;
  pending: number;
  tail: Promise<void>;
}

function queueReportPreference<T>(
  queues: Map<string, PreferenceQueue<T>>,
  scopeKey: string,
  current: T,
  value: T,
  persist: () => Promise<unknown>,
  setPreference: Dispatch<SetStateAction<ScopedPreference<T> | null>>,
  errorMessage: string
) {
  let queue = queues.get(scopeKey);
  if ((queue?.latest ?? current) === value) return;
  if (!queue) {
    queue = { latest: current, confirmed: current, revision: 0, pending: 0, tail: Promise.resolve() };
    queues.set(scopeKey, queue);
  }
  const activeQueue = queue;
  activeQueue.latest = value;
  const revision = ++activeQueue.revision;
  activeQueue.pending += 1;
  setPreference((previous) => previous?.scopeKey === scopeKey ? { scopeKey, value } : previous);
  activeQueue.tail = activeQueue.tail.then(async () => {
    try {
      await persist();
      activeQueue.confirmed = value;
    } catch {
      toast.error(errorMessage);
      if (activeQueue.revision === revision) {
        activeQueue.latest = activeQueue.confirmed;
        setPreference((previous) => previous?.scopeKey === scopeKey
          ? { scopeKey, value: activeQueue.confirmed }
          : previous);
      }
    } finally {
      activeQueue.pending -= 1;
      if (activeQueue.pending === 0) queues.delete(scopeKey);
    }
  });
}

export function useColumnVisibilityPreference({ viewType, externalDbId, viewKey }: Scope) {
  const [hiddenColumnKeys, setHiddenColumnKeys] = useState<string[] | null>(null);
  const [hasColumnVisibilityPreference, setHasColumnVisibilityPreference] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [reportFormat, setReportFormat] = useState<ScopedPreference<ReportNumberFormat> | null>(null);
  const [reportScale, setReportScale] = useState<ScopedPreference<ReportAmountScale> | null>(null);
  const formatQueues = useRef(new Map<string, PreferenceQueue<ReportNumberFormat>>());
  const scaleQueues = useRef(new Map<string, PreferenceQueue<ReportAmountScale>>());
  const pendingSaveRef = useRef<PendingSave | null>(null);
  const requestIdRef = useRef(0);

  const scopeKey = useMemo(
    () => `${viewType}:${externalDbId}:${viewKey}`,
    [externalDbId, viewKey, viewType]
  );

  const persist = useCallback(
    (pending: Omit<PendingSave, 'timer'>) => {
      void saveViewPreference(
        pending.viewType,
        pending.externalDbId,
        pending.viewKey,
        pending.hiddenColumnKeys
      ).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause : new Error('column preference save failed'));
        toast.error(getLocaleTexts().common.errors.columnPreferenceSave);
      });
    },
    []
  );

  useEffect(() => {
    setReportFormat(null);
    setReportScale(null);
    if (!externalDbId || !viewKey) {
      setHiddenColumnKeys(null);
      setHasColumnVisibilityPreference(null);
      setLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    // Keep in-flight values even if their saves finish before this load returns.
    const formatAtLoad = formatQueues.current.get(scopeKey);
    const scaleAtLoad = scaleQueues.current.get(scopeKey);
    setHiddenColumnKeys(null);
    setHasColumnVisibilityPreference(null);
    setLoading(true);
    setError(null);

    getViewPreference(viewType, externalDbId, viewKey, controller.signal)
      .then((preference) => {
        if (requestId === requestIdRef.current) {
          setHiddenColumnKeys(preference.hiddenColumnKeys);
          setHasColumnVisibilityPreference(
            preference.hasColumnVisibilityPreference ?? preference.hiddenColumnKeys.length > 0
          );
          if (viewType === 'report') {
            setReportFormat({
              scopeKey,
              value: (formatQueues.current.get(scopeKey) ?? formatAtLoad)?.latest ?? preference.numberFormat ?? 'standard',
            });
            setReportScale({
              scopeKey,
              value: (scaleQueues.current.get(scopeKey) ?? scaleAtLoad)?.latest ?? preference.amountScale ?? 'units',
            });
          }
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || requestId !== requestIdRef.current) return;
        setError(cause instanceof Error ? cause : new Error('No se pudo cargar la preferencia'));
        setHiddenColumnKeys([]);
        setHasColumnVisibilityPreference(false);
        toast.error(getLocaleTexts().common.errors.columnPreferenceLoad);
      })
      .finally(() => {
        if (requestId === requestIdRef.current) setLoading(false);
      });

    return () => {
      controller.abort();
      const pending = pendingSaveRef.current;
      if (!pending) return;
      clearTimeout(pending.timer);
      pendingSaveRef.current = null;
      persist(pending);
    };
  }, [externalDbId, persist, scopeKey, viewKey, viewType]);

  const save = useCallback(
    (nextHiddenColumnKeys: string[]) => {
      if (!externalDbId || !viewKey) return;

      const normalizedKeys = [...new Set(nextHiddenColumnKeys)];
      setHiddenColumnKeys(normalizedKeys);
      setHasColumnVisibilityPreference(true);
      setError(null);
      if (pendingSaveRef.current) clearTimeout(pendingSaveRef.current.timer);
      const pending = {
        viewType,
        externalDbId,
        viewKey,
        hiddenColumnKeys: normalizedKeys,
      };
      const timer = setTimeout(() => {
        pendingSaveRef.current = null;
        persist(pending);
      }, SAVE_DEBOUNCE_MS);
      pendingSaveRef.current = { ...pending, timer };
    },
    [externalDbId, persist, viewKey, viewType]
  );

  const reset = useCallback(async () => {
    if (!externalDbId || !viewKey) return;
    if (pendingSaveRef.current) {
      clearTimeout(pendingSaveRef.current.timer);
      pendingSaveRef.current = null;
    }
    try {
      await resetViewPreference(viewType, externalDbId, viewKey);
      setHiddenColumnKeys([]);
      setHasColumnVisibilityPreference(false);
      setError(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause : new Error('column preference reset failed'));
      toast.error(getLocaleTexts().common.errors.columnPreferenceReset);
      throw cause;
    }
  }, [externalDbId, viewKey, viewType]);

  const activeFormat = reportFormat?.scopeKey === scopeKey ? reportFormat : null;
  const activeScale = reportScale?.scopeKey === scopeKey ? reportScale : null;
  const saveNumberFormat = (value: ReportNumberFormat) => {
    if (!activeFormat) return;
    queueReportPreference(
      formatQueues.current, scopeKey, activeFormat.value, value,
      () => saveReportNumberFormat(externalDbId, viewKey, value),
      setReportFormat, getLocaleTexts().pages.clientReports.numberFormatSaveError
    );
  };

  const saveAmountScale = (value: ReportAmountScale) => {
    if (!activeScale) return;
    queueReportPreference(
      scaleQueues.current, scopeKey, activeScale.value, value,
      () => saveReportAmountScale(externalDbId, viewKey, value),
      setReportScale, getLocaleTexts().pages.clientReports.amountScaleSaveError
    );
  };

  return {
    hiddenColumnKeys, hasColumnVisibilityPreference, loading, error, save, reset,
    numberFormat: activeFormat?.value ?? 'standard',
    numberFormatUnavailable: !activeFormat,
    saveNumberFormat,
    amountScale: activeScale?.value ?? 'units',
    amountScaleUnavailable: !activeScale,
    saveAmountScale,
  };
}
