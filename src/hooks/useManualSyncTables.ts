'use client';

import { useState, useCallback } from 'react';
import { toast } from 'sonner';
import {
  manualSyncExternalDbTables,
  type ManualSyncPayload,
  type ManualSyncResponse,
} from '@/api/externalDbService';
import { getLocaleTexts } from '@/i18n';

export enum ManualSyncStatusEnum {
  idle = 'idle',
  syncing = 'syncing',
  success = 'success',
  error = 'error',
}

export interface UseManualSyncTablesResult {
  status: ManualSyncStatusEnum;
  sync: (payload: ManualSyncPayload) => Promise<ManualSyncResponse | null>;
  reset: () => void;
}

export function useManualSyncTables(): UseManualSyncTablesResult {
  const [status, setStatus] = useState<ManualSyncStatusEnum>(ManualSyncStatusEnum.idle);

  const locale = getLocaleTexts();
  const messages = locale.pages?.dataSources?.modal?.saveMessages;

  const sync = useCallback(
    async (payload: ManualSyncPayload): Promise<ManualSyncResponse | null> => {
      setStatus(ManualSyncStatusEnum.syncing);

      try {
        const result = await manualSyncExternalDbTables(payload);

        setStatus(ManualSyncStatusEnum.success);

        if (result.skipped.length > 0) {
          toast.warning(
            `${messages?.manualSyncPartialSuccess ?? 'Algunas tablas no se actualizaron'}: ${result.skipped.join(', ')}`,
            { duration: 5000 }
          );
        } else {
          toast.success(messages?.manualSyncSuccess ?? 'Tablas actualizadas correctamente', {
            duration: 3000,
          });
        }

        return result;
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : (messages?.manualSyncError ?? 'Error al actualizar las tablas');

        setStatus(ManualSyncStatusEnum.error);
        toast.error(errorMessage, { duration: 5000 });

        return null;
      }
    },
    [messages]
  );

  const reset = useCallback(() => {
    setStatus(ManualSyncStatusEnum.idle);
  }, []);

  return {
    status,
    sync,
    reset,
  };
}
