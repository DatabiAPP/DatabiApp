'use client';

import { updateExternalDb, type UpdateExternalDbPayload } from '@/api/externalDbService';
import type { DataSourceDetailResponse } from '@ikxvxn/databi-sharedtypes';
import { updateDataSource } from '@/store/dataSourceSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { useEntityMutation, EntityMutationStatusEnum } from '@/hooks/useEntityMutation';

export const UpdateStatusEnum = EntityMutationStatusEnum;
export type UpdateStatusEnum = EntityMutationStatusEnum;

export interface UseUpdateDataSourceResult {
  status: UpdateStatusEnum;
  update: (id: string, payload: UpdateExternalDbPayload) => Promise<DataSourceDetailResponse | null>;
  reset: () => void;
}

export function useUpdateDataSource(): UseUpdateDataSourceResult {
  const dispatch = useAppDispatch();
  const messages = getLocaleTexts().pages?.dataSources?.modal?.saveMessages;

  const { status, mutate, reset } = useEntityMutation<
    [string, UpdateExternalDbPayload],
    DataSourceDetailResponse
  >({
    mutationFn: updateExternalDb,
    onSuccess: (updated) => dispatch(updateDataSource(updated)),
    messages: {
      success: messages?.updateSuccess ?? 'Base de datos actualizada correctamente',
      error: messages?.updateError ?? 'Error al actualizar la base de datos',
    },
  });

  return { status, update: mutate, reset };
}
