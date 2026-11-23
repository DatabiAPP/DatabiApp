'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/api/apiClient';
import { fetchReportTemplates, type ReportTemplate } from '@/api/reportServices';
import { getLocaleTexts } from '@/i18n';

const TEMPLATE_TTL_MS = 60_000;

export function useReportTemplates(
  scopeKey: string | null,
  open: boolean,
  companyId: string | null
) {
  const [state, setState] = useState<{
    scopeKey: string | null;
    items: ReportTemplate[];
    loading: boolean;
    error: string | null;
  }>({ scopeKey: null, items: [], loading: false, error: null });
  const requestId = useRef(0);
  const activeScope = useRef(scopeKey);
  const loadedAt = useRef(0);
  const revision = useRef(0);
  const mutations = useRef(new Map<string, { revision: number; item: ReportTemplate | null }>());
  const inFlight = useRef<{
    scopeKey: string;
    controller: AbortController;
    promise: Promise<void>;
  } | null>(null);

  const refresh = useCallback((): Promise<void> => {
    if (!scopeKey || !companyId) return Promise.resolve();
    if (inFlight.current?.scopeKey === scopeKey) return inFlight.current.promise;
    const currentRequest = ++requestId.current;
    const startingRevision = revision.current;
    const controller = new AbortController();
    setState((current) => ({
      scopeKey,
      items: current.scopeKey === scopeKey ? current.items : [],
      loading: true,
      error: null,
    }));
    const promise = fetchReportTemplates(companyId, controller.signal)
      .then((items) => {
        if (controller.signal.aborted || requestId.current !== currentRequest) return;
        const reconciled = new Map(items.map((item) => [item.id, item]));
        for (const [id, mutation] of mutations.current) {
          if (mutation.revision <= startingRevision) continue;
          if (mutation.item) reconciled.set(id, mutation.item);
          else reconciled.delete(id);
        }
        loadedAt.current = Date.now();
        setState({
          scopeKey,
          items: [...reconciled.values()].sort((left, right) =>
            (right.updatedAt ?? '').localeCompare(left.updatedAt ?? '')),
          loading: false,
          error: null,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || requestId.current !== currentRequest) return;
        loadedAt.current = 0;
        setState((current) => ({
          ...current,
          loading: false,
          error: error instanceof ApiError
            ? error.message
            : getLocaleTexts().pages.clientReports.templateListError,
        }));
      })
      .finally(() => {
        if (requestId.current === currentRequest) inFlight.current = null;
      });
    inFlight.current = { scopeKey, controller, promise };
    return promise;
  }, [companyId, scopeKey]);

  useEffect(() => {
    activeScope.current = scopeKey;
    loadedAt.current = 0;
    mutations.current.clear();
    setState({ scopeKey, items: [], loading: Boolean(scopeKey), error: null });
    void refresh();
    return () => {
      activeScope.current = null;
      requestId.current += 1;
      inFlight.current?.controller.abort();
      inFlight.current = null;
    };
  }, [scopeKey, refresh]);

  useEffect(() => {
    if (open && Date.now() - loadedAt.current >= TEMPLATE_TTL_MS) void refresh();
  }, [open, refresh]);

  const upsert = useCallback((item: ReportTemplate) => {
    if (!scopeKey || activeScope.current !== scopeKey) return;
    mutations.current.set(item.id, { revision: ++revision.current, item });
    setState((current) => current.scopeKey === scopeKey ? {
      ...current,
      items: [item, ...current.items.filter((existing) => existing.id !== item.id)],
    } : current);
  }, [scopeKey]);

  const remove = useCallback((id: string) => {
    if (!scopeKey || activeScope.current !== scopeKey) return;
    mutations.current.set(id, { revision: ++revision.current, item: null });
    setState((current) => current.scopeKey === scopeKey ? {
      ...current,
      items: current.items.filter((item) => item.id !== id),
    } : current);
  }, [scopeKey]);

  return {
    templates: state.scopeKey === scopeKey ? state.items : [],
    loading: !scopeKey || state.scopeKey !== scopeKey || state.loading,
    error: state.scopeKey === scopeKey ? state.error : null,
    refresh,
    upsert,
    remove,
  };
}
