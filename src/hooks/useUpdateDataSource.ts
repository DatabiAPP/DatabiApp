'use client';

import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { updateExternalDb, type UpdateExternalDbPayload } from '@/api/externalDbService';
import { withMinDelay } from '@/hooks/useMinDelay';
import type { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { updateDataSource } from '@/store/dataSourceSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { normalizeError } from '@/utils/errorNormalizer';

export enum UpdateStatusEnum {
  idle = 'idle',
  saving = 'saving',
  success = 'success',
  error = 'error',
}

export interface UseUpdateDataSourceResult {
  status: UpdateStatusEnum;
  update: (id: string, payload: UpdateExternalDbPayload) => Promise<IExternalDbClient | null>;
  reset: () => void;
}

export function useUpdateDataSource(): UseUpdateDataSourceResult {
  const [status, setStatus] = useState<UpdateStatusEnum>(UpdateStatusEnum.idle);
  const dispatch = useAppDispatch();

  const locale = getLocaleTexts();
  const messages = locale.pages?.dataSources?.modal?.saveMessages;

  const update = useCallback(
    async (id: string, payload: UpdateExternalDbPayload): Promise<IExternalDbClient | null> => {
      setStatus(UpdateStatusEnum.saving);

      try {
        const updated = await withMinDelay(updateExternalDb(id, payload));

        // Actualizar en el store de Redux
        dispatch(updateDataSource(updated));

        setStatus(UpdateStatusEnum.success);
        toast.success(messages?.updateSuccess ?? 'Base de datos actualizada correctamente', {
          duration: 3000,
        });

        return updated;
      } catch (error: unknown) {
        const normalized = normalizeError(error);
        const errorMessage =
          normalized.type === 'payload_too_large'
            ? locale.common.errors.payloadTooLarge
            : error instanceof Error
              ? error.message
              : (messages?.updateError ?? 'Error al actualizar la base de datos');

        setStatus(UpdateStatusEnum.error);
        toast.error(errorMessage, { duration: 5000 });

        return null;
      }
    },
    [dispatch, messages]
  );

  const reset = useCallback(() => {
    setStatus(UpdateStatusEnum.idle);
  }, []);

  return {
    status,
    update,
    reset,
  };
}
