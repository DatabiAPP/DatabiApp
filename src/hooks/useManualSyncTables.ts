'use client';

import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  manualSyncExternalDbTables,
  getManualSyncProgress,
  type ManualSyncPayload,
  type ManualSyncResponse,
  type ManualSyncProgress,
} from '@/api/externalDbService';
import { getLocaleTexts } from '@/i18n';

export enum ManualSyncStatusEnum {
  idle = 'idle',
  syncing = 'syncing',
  success = 'success',
  error = 'error',
}

const PROGRESS_POLL_INTERVAL_MS = 1000;

export interface UseManualSyncTablesResult {
  status: ManualSyncStatusEnum;
  /** Progreso tabla por tabla de la actualización en curso (o de la última corrida). */
  progress: ManualSyncProgress | null;
  sync: (payload: ManualSyncPayload) => Promise<ManualSyncResponse | null>;
  reset: () => void;
}

export function useManualSyncTables(): UseManualSyncTablesResult {
  const [status, setStatus] = useState<ManualSyncStatusEnum>(ManualSyncStatusEnum.idle);
  const [progress, setProgress] = useState<ManualSyncProgress | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const locale = getLocaleTexts();
  const messages = locale.pages?.dataSources?.modal?.saveMessages;

  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  const sync = useCallback(
    async (payload: ManualSyncPayload): Promise<ManualSyncResponse | null> => {
      setStatus(ManualSyncStatusEnum.syncing);
      setProgress(null);

      stopPolling();
      pollIntervalRef.current = setInterval(() => {
        getManualSyncProgress(payload.externalDbId)
          .then(setProgress)
          .catch(() => {
            // El polling de progreso es solo informativo; un fallo puntual no debe interrumpir el sync.
          });
      }, PROGRESS_POLL_INTERVAL_MS);

      try {
        const result = await manualSyncExternalDbTables(payload);
        stopPolling();
        // Última consulta para reflejar el estado final (checkmarks/errores) de cada tabla.
        getManualSyncProgress(payload.externalDbId)
          .then(setProgress)
          .catch(() => {});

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
        stopPolling();
        const errorMessage =
          error instanceof Error
            ? error.message
            : (messages?.manualSyncError ?? 'Error al actualizar las tablas');

        setStatus(ManualSyncStatusEnum.error);
        toast.error(errorMessage, { duration: 5000 });

        return null;
      }
    },
    [messages, stopPolling]
  );

  const reset = useCallback(() => {
    stopPolling();
    setStatus(ManualSyncStatusEnum.idle);
    setProgress(null);
  }, [stopPolling]);

  return {
    status,
    progress,
    sync,
    reset,
  };
}
