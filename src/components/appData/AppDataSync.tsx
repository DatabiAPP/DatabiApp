'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { clearSession, selectIsAuthenticated, selectSelectedCompanyId } from '@/store/authSlice';
import { fetchDataSources } from '@/store/dataSourceSlice';

const REFRESH_INTERVAL_MS = 180_000;

export default function AppDataSync() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);

  useEffect(() => {
    if (!isAuthenticated || !selectedCompanyId) return;

    let cancelled = false;
    let retryTimer: number | undefined;

    const loadDataSources = async () => {
      const result = await dispatch(fetchDataSources(selectedCompanyId));
      if (!cancelled && fetchDataSources.rejected.match(result)) {
        if (result.error?.name === 'ConditionError') return;
        if (result.payload && result.payload.status === 401) {
          dispatch(clearSession());
          router.replace('/login');
          return;
        }
        retryTimer = window.setTimeout(loadDataSources, 2000);
      }
    };

    void loadDataSources();

    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [dispatch, isAuthenticated, router, selectedCompanyId]);

  useEffect(() => {
    if (!isAuthenticated || !selectedCompanyId) return;

    const refreshIfStale = () => {
      void dispatch(fetchDataSources(selectedCompanyId));
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') refreshIfStale();
    };

    window.addEventListener('focus', refreshIfStale);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const intervalId = window.setInterval(refreshIfStale, REFRESH_INTERVAL_MS);

    return () => {
      window.removeEventListener('focus', refreshIfStale);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [dispatch, isAuthenticated, selectedCompanyId]);

  return null;
}
