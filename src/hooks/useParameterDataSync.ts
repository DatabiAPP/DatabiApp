'use client';

import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { selectSelectedCompanyId } from '@/store/authSlice';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { fetchParameters } from '@/store/parameterSlice';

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

    void dispatch(fetchParameters(dataSources.map((source) => source.id)));
  }, [dataSources, dispatch, loadedCompanyId, selectedCompanyId]);
}
