'use client';

import { useEffect, useState, useRef, useCallback } from 'react';

/**
 * Hook genérico de polling que monitorea cambios de estado en un recurso.
 *
 * @param id ID del recurso a monitorear
 * @param fetchFn Función para obtener el recurso actualizado
 * @param onUpdate Callback ejecutado cuando el recurso cambia
 * @param shouldContinue Predicado que retorna si debe continuar polling
 * @param enabled Habilitar/deshabilitar polling
 * @param intervalMs Intervalo entre polls en ms
 * @returns { isPolling, currentStatus, stopPolling }
 */
export function useStatusPolling<T extends { status?: string }>(
  id: string | undefined,
  fetchFn: (id: string) => Promise<T>,
  onUpdate: (resource: T) => void,
  shouldContinue: (resource: T | undefined) => boolean,
  enabled: boolean = true,
  intervalMs: number = 2000
): {
  isPolling: boolean;
  currentStatus: T | undefined;
  stopPolling: () => void;
} {
  const [isPolling, setIsPolling] = useState(false);
  const [currentStatus, setCurrentStatus] = useState<T | undefined>(undefined);
  const intervalIdRef = useRef<NodeJS.Timeout | null>(null);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const stopPolling = useCallback(() => {
    if (intervalIdRef.current) {
      clearInterval(intervalIdRef.current);
      intervalIdRef.current = null;
    }
    setIsPolling(false);
  }, []);

  const startPolling = useCallback(async () => {
    if (!id) return;

    setIsPolling(true);

    const poll = async () => {
      if (!enabledRef.current || !id) {
        stopPolling();
        return;
      }

      try {
        const resource = await fetchFn(id);
        setCurrentStatus(resource);
        onUpdate(resource);

        if (!shouldContinue(resource)) {
          stopPolling();
        }
      } catch (error) {
        console.error('Polling error:', error);
        // Continue polling even on error to allow recovery
      }
    };

    // Poll immediately
    await poll();

    // Set up interval for subsequent polls
    if (enabledRef.current) {
      intervalIdRef.current = setInterval(poll, intervalMs);
    }
  }, [id, fetchFn, onUpdate, shouldContinue, intervalMs, stopPolling]);

  useEffect(() => {
    if (enabled && id) {
      startPolling();
    } else {
      stopPolling();
    }

    return () => {
      stopPolling();
    };
  }, [enabled, id, startPolling, stopPolling]);

  return { isPolling, currentStatus, stopPolling };
}
