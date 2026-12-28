'use client';

import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { fetchParameters } from '@/store/parameterSlice';

const RETRY_INTERVAL_MS = 10_000;

export function useParameterDataSync(options?: { enabled?: boolean }) {
  const enabled = options?.enabled ?? true;
  const dispatch = useAppDispatch();
  const selectedCompanyId = useAppSelector(selectSelectedCompanyId);
  const invalidationEpoch = useAppSelector((state) => state.parameter.invalidationEpoch);
  const externalDbIdsKey = useAppSelector((state) => {
    if (!enabled || !selectedCompanyId || state.dataSources.loadedCompanyId !== selectedCompanyId) {
      return '';
    }
    return state.dataSources.items
      .map((source) => source.id)
      .sort()
      .join(',');
  });

  useEffect(() => {
    if (!enabled || !selectedCompanyId || !externalDbIdsKey) {
      return;
    }

    let cancelled = false;
    let retryTimeoutId: number | undefined;
    const externalDbIds = externalDbIdsKey.split(',');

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
  }, [dispatch, enabled, externalDbIdsKey, invalidationEpoch, selectedCompanyId]);
}
