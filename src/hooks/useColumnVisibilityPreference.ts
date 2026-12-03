'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getLocaleTexts } from '@/i18n';
import {
  getViewPreference,
  resetViewPreference,
  saveReportNumberFormat,
  saveViewPreference,
  type ViewPreferenceType,
} from '@/api/viewPreferenceService';
import type { ReportNumberFormat } from '@/components/reports/reportNumberFormat';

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

export function useColumnVisibilityPreference({ viewType, externalDbId, viewKey }: Scope) {
  const [hiddenColumnKeys, setHiddenColumnKeys] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [reportFormat, setReportFormat] = useState<{
    scopeKey: string;
    value: ReportNumberFormat;
  } | null>(null);
  const [savingNumberFormat, setSavingNumberFormat] = useState(false);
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
    if (!externalDbId || !viewKey) {
      setHiddenColumnKeys(null);
      setLoading(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    setHiddenColumnKeys(null);
    setLoading(true);
    setError(null);

    getViewPreference(viewType, externalDbId, viewKey, controller.signal)
      .then((preference) => {
        if (requestId === requestIdRef.current) {
          setHiddenColumnKeys(preference.hiddenColumnKeys);
          if (viewType === 'report') {
            setReportFormat({ scopeKey, value: preference.numberFormat ?? 'standard' });
          }
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || requestId !== requestIdRef.current) return;
        setError(cause instanceof Error ? cause : new Error('No se pudo cargar la preferencia'));
        setHiddenColumnKeys([]);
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
      setError(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause : new Error('column preference reset failed'));
      toast.error(getLocaleTexts().common.errors.columnPreferenceReset);
      throw cause;
    }
  }, [externalDbId, viewKey, viewType]);

  const activeFormat = reportFormat?.scopeKey === scopeKey ? reportFormat : null;
  const saveNumberFormat = async (value: ReportNumberFormat) => {
    if (!activeFormat || savingNumberFormat || activeFormat.value === value) return;
    setSavingNumberFormat(true);
    try {
      await saveReportNumberFormat(externalDbId, viewKey, value);
      setReportFormat((current) => current?.scopeKey === scopeKey ? { scopeKey, value } : current);
    } catch {
      toast.error(getLocaleTexts().pages.clientReports.numberFormatSaveError);
    } finally {
      setSavingNumberFormat(false);
    }
  };

  return {
    hiddenColumnKeys, loading, error, save, reset,
    numberFormat: activeFormat?.value ?? 'standard',
    numberFormatDisabled: !activeFormat || savingNumberFormat,
    saveNumberFormat,
  };
}
