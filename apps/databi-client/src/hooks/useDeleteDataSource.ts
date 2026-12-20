'use client';

import { deleteExternalDb } from '@/api/externalDbService';
import { addDataSource, removeDataSource } from '@/store/dataSourceSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { useDeleteEntity } from '@/hooks/useDeleteEntity';
import type { DataSourceListItem } from '@ikxvxn/databi-sharedtypes';

export function useDeleteDataSource() {
  const dispatch = useAppDispatch();
  const items = useAppSelector((state) => state.dataSources.items);
  const messages = getLocaleTexts().pages?.dataSources?.modal?.saveMessages;

  return useDeleteEntity<DataSourceListItem>({
    items,
    getId: (item) => item.id,
    deleteFn: deleteExternalDb,
    onRemove: (id) => dispatch(removeDataSource(id)),
    onRestore: (item) => dispatch(addDataSource(item)),
    messages: {
      success: messages?.deleteSuccess ?? 'Fuente eliminada',
      error: messages?.deleteError ?? 'Error eliminando fuente',
    },
  });
}
