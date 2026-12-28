'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { clearSession, selectIsAuthenticated, selectSelectedCompanyId } from '@/store/authSlice';
import { fetchDataSources } from '@/store/dataSourceSlice';
import { TIMING } from '@/config/timing';
import { getLocaleTexts } from '@/i18n';
import type { SyncRunSummary } from '@ikxvxn/databi-sharedtypes';

const REFRESH_INTERVAL_MS = TIMING.SYNC_MONITOR_DISCOVERY_INTERVAL_MS;
const RETRY_INTERVAL_MS = 10_000;

export default function AppDataSync() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const dataSources = useAppSelector((state) => state.dataSources.items);
  const activeModalDataSourceId = useAppSelector(
    (state) => state.dataSources.activeModalDataSourceId
  );
  const observedRunsRef = useRef(new Map<string, { id: string; status: string }>());
  const locale = getLocaleTexts();

  useEffect(() => {
    if (!isAuthenticated || !selectedCompanyId) return;

    let cancelled = false;
    let retryTimeoutId: number | undefined;

    const loadDataSources = async () => {
      const result = await dispatch(fetchDataSources(selectedCompanyId));
      if (!cancelled && fetchDataSources.rejected.match(result)) {
        if (result.error?.name === 'ConditionError') return;
        if (result.payload && result.payload.status === 401) {
          dispatch(clearSession());
          router.replace('/login');
          return;
        }
        retryTimeoutId = window.setTimeout(loadDataSources, RETRY_INTERVAL_MS);
      }
    };

    const retryNow = () => {
      if (retryTimeoutId !== undefined) window.clearTimeout(retryTimeoutId);
      void loadDataSources();
    };

    void loadDataSources();
    window.addEventListener('online', retryNow);

    return () => {
      cancelled = true;
      if (retryTimeoutId !== undefined) window.clearTimeout(retryTimeoutId);
      window.removeEventListener('online', retryNow);
    };
  }, [dispatch, isAuthenticated, router, selectedCompanyId]);

  const hasActiveSync = useAppSelector((state) =>
    state.dataSources.items.some(
      (source) =>
        source.status === 'syncing' ||
        (source.sync !== null && source.sync !== undefined && !isTerminal(source.sync.status))
    )
  );
  const hasActiveSyncRef = useRef(hasActiveSync);
  hasActiveSyncRef.current = hasActiveSync;

  useEffect(() => {
    if (!isAuthenticated || !selectedCompanyId) return;

    const refreshDataSources = () => {
      if (document.visibilityState !== 'visible') return;
      if (hasActiveSyncRef.current) {
        void dispatch(fetchDataSources({ companyId: selectedCompanyId, force: true }));
      } else {
        void dispatch(fetchDataSources(selectedCompanyId));
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshDataSources();
    };
    const intervalId = window.setInterval(refreshDataSources, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [dispatch, isAuthenticated, selectedCompanyId]);

  useEffect(() => {
    observedRunsRef.current.clear();
  }, [selectedCompanyId]);

  useEffect(() => {
    if (!isAuthenticated || !selectedCompanyId) return;

    for (const source of dataSources) {
      const current = source.sync;
      if (!current) continue;

      const previous = observedRunsRef.current.get(source.id);
      if (
        previous &&
        isTerminal(current.status) &&
        (previous.id !== current.id ||
          (previous.id === current.id && !isTerminal(previous.status)))
      ) {
        notifySyncFinished(
          current,
          source.name,
          locale,
          activeModalDataSourceId !== source.id,
          (href) => router.push(href)
        );
      }

      observedRunsRef.current.set(source.id, {
        id: current.id,
        status: current.status,
      });
    }
  }, [activeModalDataSourceId, dataSources, isAuthenticated, locale, router, selectedCompanyId]);

  return null;
}

function isTerminal(status: string): boolean {
  return status === 'completed' || status === 'partially_completed' || status === 'failed';
}

function notifySyncFinished(
  run: SyncRunSummary,
  sourceName: string,
  locale: ReturnType<typeof getLocaleTexts>,
  showDetailsAction: boolean,
  onNavigate: (href: string) => void
) {
  const notifications = locale.pages.dataSources.syncNotifications;
  const description =
    run.status === 'completed'
      ? notifications.completed
      : run.status === 'partially_completed'
        ? notifications.partiallyCompleted
        : notifications.failed;
  const method =
    run.status === 'completed'
      ? toast.success
      : run.status === 'failed'
        ? toast.error
        : toast.warning;
  const detailsQuery = new URLSearchParams({
    dataSourceId: run.externalDbId,
    syncRunId: run.id,
  });

  method(`${sourceName}: ${description}`, {
    actionButtonStyle: {
      backgroundColor: 'var(--databi-primary)',
      border: '1px solid var(--databi-primary)',
      borderRadius: 'var(--radius)',
      color: '#ffffff',
      fontWeight: 600,
      marginRight: '20px',
    },
    ...(showDetailsAction
      ? {
          action: {
            label: notifications.viewDetails,
            onClick: () =>
              onNavigate(
                `/centro-de-ajustes/fuentes-de-datos?${detailsQuery.toString()}`
              ),
          },
        }
      : {}),
    duration: 8000,
  });
}
