import { useCallback } from 'react';
import { useAppDispatch } from './useStore';
import { updateParameter } from '@/store/parameterSlice';
import { getVirtualParamById } from '@/api/virtualParamService';
import { useStatusPolling } from './useStatusPolling';
import type { VirtualParam, VirtualParameterStatus } from '@ikxvxn/databi-sharedtypes';

/**
 * Hook que implementa polling para monitorear cambios de estado en parámetros
 * Reutiliza el hook genérico useStatusPolling
 *
 * @param virtualParamId ID del parámetro a monitorear
 * @param enabled Habilitar/deshabilitar polling (default: true)
 * @param intervalMs Intervalo de polling en ms (default: 2000)
 */
export function useParameterStatusPolling(
  virtualParamId: string | undefined,
  enabled: boolean = true,
  intervalMs: number = 2000
): {
  isPolling: boolean;
  currentStatus: VirtualParameterStatus | undefined;
  stopPolling: () => void;
} {
  const dispatch = useAppDispatch();

  const shouldContinuePolling = useCallback((param: VirtualParam | undefined) => {
    // Si aún no hay datos, continuar hasta saber el estado real
    if (!param) return true;
    // Detener solo cuando llegamos a estado terminal
    const terminalStatuses: VirtualParameterStatus[] = ['running', 'error'];
    return !terminalStatuses.includes(param.status as VirtualParameterStatus);
  }, []);

  const { isPolling, currentStatus, stopPolling } = useStatusPolling(
    virtualParamId,
    getVirtualParamById,
    (param) => dispatch(updateParameter(param)),
    shouldContinuePolling,
    enabled,
    intervalMs
  );

  return {
    isPolling,
    currentStatus: currentStatus as VirtualParameterStatus | undefined,
    stopPolling,
  };
}
