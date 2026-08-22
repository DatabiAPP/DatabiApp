'use client';

import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import { createExternalDbFull, type CreateExternalDbPayload } from '@/api/externalDbService';
import { withMinDelay } from '@/hooks/useMinDelay';
import type { IExternalDbClient } from '@ikxvxn/databi-sharedtypes';
import { addDataSource } from '@/store/dataSourceSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { normalizeError } from '@/utils/errorNormalizer';

export enum SaveStatusEnum {
  idle = 'idle',
  saving = 'saving',
  success = 'success',
  error = 'error',
}

export interface UseSaveDataSourceResult {
  status: SaveStatusEnum;
  save: (payload: CreateExternalDbPayload) => Promise<IExternalDbClient | null>;
  reset: () => void;
}

export function useSaveDataSource(): UseSaveDataSourceResult {
  const [status, setStatus] = useState<SaveStatusEnum>(SaveStatusEnum.idle);
  const dispatch = useAppDispatch();

  const locale = getLocaleTexts();
  const messages = locale.pages?.dataSources?.modal?.saveMessages;

  const save = useCallback(
    async (payload: CreateExternalDbPayload): Promise<IExternalDbClient | null> => {
      setStatus(SaveStatusEnum.saving);

      try {
        const created = await withMinDelay(createExternalDbFull(payload));

        // Agregar al store de Redux
        dispatch(addDataSource(created));

        setStatus(SaveStatusEnum.success);
        toast.success(messages.success, { duration: 3000 });

        return created;
      } catch (error: unknown) {
        const normalized = normalizeError(error);
        const errorMessage =
          normalized.type === 'payload_too_large'
            ? locale.common.errors.payloadTooLarge
            : error instanceof Error
              ? error.message
              : messages.error;

        setStatus(SaveStatusEnum.error);
        toast.error(errorMessage, { duration: 5000 });

        return null;
      }
    },
    [dispatch, messages]
  );

  const reset = useCallback(() => {
    setStatus(SaveStatusEnum.idle);
  }, []);

  return {
    status,
    save,
    reset,
  };
}
