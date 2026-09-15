'use client';

import { createExternalDbFull, type CreateExternalDbPayload } from '@/api/externalDbService';
import type { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { addDataSource } from '@/store/dataSourceSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { useEntityMutation, EntityMutationStatusEnum } from '@/hooks/useEntityMutation';

export const SaveStatusEnum = EntityMutationStatusEnum;
export type SaveStatusEnum = EntityMutationStatusEnum;

export interface UseSaveDataSourceResult {
  status: SaveStatusEnum;
  save: (payload: CreateExternalDbPayload) => Promise<IExternalDbClient | null>;
  reset: () => void;
}

export function useSaveDataSource(): UseSaveDataSourceResult {
  const dispatch = useAppDispatch();
  const messages = getLocaleTexts().pages?.dataSources?.modal?.saveMessages;

  const { status, mutate, reset } = useEntityMutation<[CreateExternalDbPayload], IExternalDbClient>(
    {
      mutationFn: createExternalDbFull,
      onSuccess: (created) => dispatch(addDataSource(created)),
      messages: {
        success: messages?.success ?? 'Base de datos creada correctamente',
        error: messages?.error ?? 'Error al crear la base de datos',
      },
    }
  );

  return { status, save: mutate, reset };
}
