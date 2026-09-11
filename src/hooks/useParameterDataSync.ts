'use client';

import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { fetchParameters } from '@/store/parameterSlice';

const RETRY_INTERVAL_MS = 10_000;

export function useParameterDataSync() {
  const dispatch = useAppDispatch();
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const loadedCompanyId = useAppSelector((state) => state.dataSources.loadedCompanyId);

  useEffect(() => {
    if (
      !selectedCompanyId ||
      loadedCompanyId !== selectedCompanyId ||
      dataSources.length === 0
    ) {
      return;
    }

    let cancelled = false;
    let retryTimeoutId: number | undefined;
    const externalDbIds = dataSources.map((source) => source.id);

    const loadParameters = async () => {
      const result = await dispatch(fetchParameters(externalDbIds));
      if (
        !cancelled &&
        fetchParameters.rejected.match(result) &&
        result.error?.name !== 'ConditionError'
      ) {
        retryTimeoutId = window.setTimeout(loadParameters, RETRY_INTERVAL_MS);
      }
    };

    const retryNow = () => {
      if (retryTimeoutId !== undefined) window.clearTimeout(retryTimeoutId);
      void loadParameters();
    };

    void loadParameters();
    window.addEventListener('online', retryNow);

    return () => {
      cancelled = true;
      if (retryTimeoutId !== undefined) window.clearTimeout(retryTimeoutId);
      window.removeEventListener('online', retryNow);
    };
  }, [dataSources, dispatch, loadedCompanyId, selectedCompanyId]);
}
