'use client';

import { useCallback, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { ReactReduxContext } from 'react-redux';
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
import { getScopedCached, invalidateScopedCache, peekScopedCached } from '@/api/scopedCache';
import { selectCurrentCompanyId, selectSession } from '@/store/authSlice';
import type { RootState } from '@/store/store';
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
  columnOrder?: string[];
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
  const [columnOrder, setColumnOrder] = useState<ScopedPreference<string[]> | null>(null);
  const [hasColumnVisibilityPreference, setHasColumnVisibilityPreference] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [reportFormat, setReportFormat] = useState<ScopedPreference<ReportNumberFormat> | null>(null);
  const [reportScale, setReportScale] = useState<ScopedPreference<ReportAmountScale> | null>(null);
  const formatQueues = useRef(new Map<string, PreferenceQueue<ReportNumberFormat>>());
  const scaleQueues = useRef(new Map<string, PreferenceQueue<ReportAmountScale>>());
  const pendingSaveRef = useRef<PendingSave | null>(null);
  const requestIdRef = useRef(0);

  const reduxContext = useContext(ReactReduxContext);
  const reduxState = reduxContext?.store.getState() as RootState | undefined;
  const session = reduxState ? selectSession(reduxState) : null;
  const companyId = reduxState ? selectCurrentCompanyId(reduxState) : null;
  const userId = session?.user.id ?? '';
  const sessionKey = session?.expiresAt ?? '';
  const scopeKey = useMemo(
    () => `${viewType}:${externalDbId}:${viewKey}`,
    [externalDbId, viewKey, viewType]
  );
  const cacheKey = useMemo(
    () => `view-preference:${userId}:${sessionKey}:${companyId ?? ''}:${scopeKey}`,
    [companyId, scopeKey, sessionKey, userId]
  );
  const layoutWrites = useRef(new Map<string, Promise<void>>());
  const confirmedLayouts = useRef(new Map<string, {
    hiddenColumnKeys: string[];
    columnOrder: string[];
    configured: boolean;
  }>());
  const activeCacheKey = useRef(cacheKey);
  useEffect(() => { activeCacheKey.current = cacheKey; }, [cacheKey]);

  const persist = useCallback(
    (pending: Omit<PendingSave, 'timer'>) => {
      invalidateScopedCache(cacheKey);
      const write = (layoutWrites.current.get(cacheKey) ?? Promise.resolve()).then(() => saveViewPreference(
        pending.viewType,
        pending.externalDbId,
        pending.viewKey,
        pending.hiddenColumnKeys,
        pending.columnOrder,
      )).then((saved) => {
        confirmedLayouts.current.set(cacheKey, {
          hiddenColumnKeys: saved.hiddenColumnKeys,
          columnOrder: saved.columnOrder ?? [],
          configured: saved.hasColumnVisibilityPreference,
        });
      }).catch((cause: unknown) => {
        toast.error(getLocaleTexts().common.errors.columnPreferenceSave);
        if (activeCacheKey.current !== cacheKey || layoutWrites.current.get(cacheKey) !== write || pendingSaveRef.current) return;
        const confirmed = confirmedLayouts.current.get(cacheKey);
        setHiddenColumnKeys(confirmed?.hiddenColumnKeys ?? []);
        setColumnOrder({ scopeKey: cacheKey, value: confirmed?.columnOrder ?? [] });
        setHasColumnVisibilityPreference(confirmed?.configured ?? false);
        setError(cause instanceof Error ? cause : new Error('column preference save failed'));
      }).finally(() => {
        if (layoutWrites.current.get(cacheKey) === write) layoutWrites.current.delete(cacheKey);
      });
      layoutWrites.current.set(cacheKey, write);
    },
    [cacheKey]
  );

  useEffect(() => {
    const rememberLayout = (preference: Awaited<ReturnType<typeof getViewPreference>>) => {
      const configured = preference.hasColumnVisibilityPreference ?? preference.hiddenColumnKeys.length > 0;
      const order = preference.columnOrder ?? [];
      confirmedLayouts.current.set(cacheKey, { hiddenColumnKeys: preference.hiddenColumnKeys, columnOrder: order, configured });
      setHiddenColumnKeys(preference.hiddenColumnKeys);
      setColumnOrder({ scopeKey: cacheKey, value: order });
      setHasColumnVisibilityPreference(configured);
    };
    if (!externalDbId || !viewKey) {
      setReportFormat(null);
      setReportScale(null);
      setHiddenColumnKeys(null);
      setColumnOrder(null);
      setHasColumnVisibilityPreference(null);
      setLoading(false);
      return;
    }

    const pendingWrite = layoutWrites.current.get(cacheKey);
    const cachedPref = pendingWrite ? undefined : peekScopedCached<Awaited<ReturnType<typeof getViewPreference>>>(cacheKey);
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    // Keep in-flight values even if their saves finish before this load returns.
    const formatAtLoad = formatQueues.current.get(scopeKey);
    const scaleAtLoad = scaleQueues.current.get(scopeKey);

    if (cachedPref) {
      rememberLayout(cachedPref);
      if (viewType === 'report') {
        setReportFormat({
          scopeKey,
          value: (formatQueues.current.get(scopeKey) ?? formatAtLoad)?.latest ?? cachedPref.numberFormat ?? 'standard',
        });
        setReportScale({
          scopeKey,
          value: (scaleQueues.current.get(scopeKey) ?? scaleAtLoad)?.latest ?? cachedPref.amountScale ?? 'units',
        });
      }
      setLoading(false);
      setError(null);
      return () => {
        controller.abort();
        const pending = pendingSaveRef.current;
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingSaveRef.current = null;
        persist(pending);
      };
    }

    setReportFormat(null);
    setReportScale(null);
    setHiddenColumnKeys(null);
    setColumnOrder(null);
    setHasColumnVisibilityPreference(null);
    setLoading(true);
    setError(null);

    getScopedCached(
      cacheKey,
      async (signal) => {
        await pendingWrite;
        return getViewPreference(viewType, externalDbId, viewKey, signal);
      },
      { signal: controller.signal, ttlMs: 60_000 }
    )
      .then((preference) => {
        if (requestId === requestIdRef.current) {
          rememberLayout(preference);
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
  }, [cacheKey, externalDbId, persist, scopeKey, viewKey, viewType]);

  const save = useCallback(
    (nextHiddenColumnKeys: string[], nextColumnOrder?: string[]) => {
      if (!externalDbId || !viewKey) return;

      const normalizedKeys = [...new Set(nextHiddenColumnKeys)];
      setHiddenColumnKeys(normalizedKeys);
      const order = nextColumnOrder ?? pendingSaveRef.current?.columnOrder;
      if (order) setColumnOrder({ scopeKey: cacheKey, value: order });
      setHasColumnVisibilityPreference(true);
      setError(null);
      if (pendingSaveRef.current) clearTimeout(pendingSaveRef.current.timer);
      const pending = {
        viewType,
        externalDbId,
        viewKey,
        hiddenColumnKeys: normalizedKeys,
        columnOrder: order,
      };
      const timer = setTimeout(() => {
        pendingSaveRef.current = null;
        persist(pending);
      }, SAVE_DEBOUNCE_MS);
      pendingSaveRef.current = { ...pending, timer };
    },
    [cacheKey, externalDbId, persist, viewKey, viewType]
  );

  const reset = useCallback(async () => {
    if (!externalDbId || !viewKey) return;
    if (pendingSaveRef.current) {
      clearTimeout(pendingSaveRef.current.timer);
      pendingSaveRef.current = null;
    }
    try {
      invalidateScopedCache(cacheKey);
      await layoutWrites.current.get(cacheKey);
      await resetViewPreference(viewType, externalDbId, viewKey);
      confirmedLayouts.current.delete(cacheKey);
      if (activeCacheKey.current !== cacheKey) return;
      setHiddenColumnKeys([]);
      setColumnOrder({ scopeKey: cacheKey, value: [] });
      setHasColumnVisibilityPreference(false);
      setError(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause : new Error('column preference reset failed'));
      toast.error(getLocaleTexts().common.errors.columnPreferenceReset);
      throw cause;
    }
  }, [cacheKey, externalDbId, viewKey, viewType]);

  const activeFormat = reportFormat?.scopeKey === scopeKey ? reportFormat : null;
  const activeScale = reportScale?.scopeKey === scopeKey ? reportScale : null;
  const saveNumberFormat = (value: ReportNumberFormat) => {
    if (!activeFormat) return;
    invalidateScopedCache(cacheKey);
    queueReportPreference(
      formatQueues.current, scopeKey, activeFormat.value, value,
      () => saveReportNumberFormat(externalDbId, viewKey, value),
      setReportFormat, getLocaleTexts().pages.clientReports.numberFormatSaveError
    );
  };

  const saveAmountScale = (value: ReportAmountScale) => {
    if (!activeScale) return;
    invalidateScopedCache(cacheKey);
    queueReportPreference(
      scaleQueues.current, scopeKey, activeScale.value, value,
      () => saveReportAmountScale(externalDbId, viewKey, value),
      setReportScale, getLocaleTexts().pages.clientReports.amountScaleSaveError
    );
  };

  return {
    hiddenColumnKeys, columnOrder: columnOrder?.scopeKey === cacheKey ? columnOrder.value : undefined,
    hasColumnVisibilityPreference, loading, error, save, reset,
    numberFormat: activeFormat?.value ?? 'standard',
    numberFormatUnavailable: !activeFormat,
    saveNumberFormat,
    amountScale: activeScale?.value ?? 'units',
    amountScaleUnavailable: !activeScale,
    saveAmountScale,
  };
}
