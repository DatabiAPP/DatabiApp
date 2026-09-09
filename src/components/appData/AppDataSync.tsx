'use client';

import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import {
  fetchDataSources,
  selectNormalizedDataSources,
} from '@/store/dataSourceSlice';
import { fetchParameters } from '@/store/parameterSlice';

const REFRESH_INTERVAL_MS = 180_000;

export default function AppDataSync() {
  const dispatch = useAppDispatch();
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const loadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);

  useEffect(() => {
    if (!selectedCompanyId) return;
    void dispatch(fetchDataSources(selectedCompanyId));
  }, [dispatch, selectedCompanyId]);

  useEffect(() => {
    if (!selectedCompanyId || loadedCompanyId !== selectedCompanyId || dataSources.length === 0) {
      return;
    }
    void dispatch(fetchParameters(dataSources.map((source) => source.id)));
  }, [dataSources, dispatch, loadedCompanyId, selectedCompanyId]);

  useEffect(() => {
    if (!selectedCompanyId) return;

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
  }, [dispatch, selectedCompanyId]);

  return null;
}
