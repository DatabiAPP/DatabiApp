'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import {
  manualSyncExternalDbTables,
  type ManualSyncPayload,
  type ManualSyncResponse,
} from '@/api/externalDbService';
import { getLocaleTexts } from '@/i18n';
import type { SyncRunDetail } from '@ikxvxn/databi-sharedtypes';

export enum ManualSyncStatusEnum {
  idle = 'idle',
  syncing = 'syncing',
  success = 'success',
  error = 'error',
}

export interface UseManualSyncTablesResult {
  status: ManualSyncStatusEnum;
  /** Progreso tabla por tabla de la actualización en curso (o de la última corrida). */
  progress: SyncRunDetail | null;
  sync: (payload: ManualSyncPayload) => Promise<ManualSyncResponse | null>;
  reset: () => void;
}

export function useManualSyncTables(): UseManualSyncTablesResult {
  const [status, setStatus] = useState<ManualSyncStatusEnum>(ManualSyncStatusEnum.idle);
  const [progress, setProgress] = useState<SyncRunDetail | null>(null);

  const locale = getLocaleTexts();
  const messages = locale.pages?.dataSources?.modal?.saveMessages;

  const sync = useCallback(
    async (payload: ManualSyncPayload): Promise<ManualSyncResponse | null> => {
      setStatus(ManualSyncStatusEnum.syncing);
      setProgress(null);

      try {
        const result = await manualSyncExternalDbTables(payload);
        setStatus(Object.keys(result.failed).length > 0
          ? ManualSyncStatusEnum.error
          : ManualSyncStatusEnum.success);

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
    setProgress(null);
  }, []);

  return {
    status,
    progress,
    sync,
    reset,
  };
}
