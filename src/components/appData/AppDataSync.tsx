'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { clearSession, selectIsAuthenticated, selectSelectedCompanyId } from '@/store/authSlice';
import { fetchDataSources } from '@/store/dataSourceSlice';

const REFRESH_INTERVAL_MS = 180_000;
const RETRY_INTERVAL_MS = 10_000;

export default function AppDataSync() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);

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

  useEffect(() => {
    if (!isAuthenticated || !selectedCompanyId) return;

    const intervalId = window.setInterval(() => {
      void dispatch(fetchDataSources(selectedCompanyId));
    }, REFRESH_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [dispatch, isAuthenticated, selectedCompanyId]);

  return null;
}
