'use client';

import { useMemo, useRef, useCallback } from 'react';

/**
 * Hook reutilizable para detectar si hay cambios entre un estado actual y un estado original.
 * Usa comparación profunda JSON para determinar si hubo cambios.
 *
 * @example
 * const { hasChanges, setOriginal, getOriginal } = useHasChanges(currentState);
 *
 * // Al cargar datos iniciales:
 * useEffect(() => { setOriginal(loadedData); }, [loadedData]);
 *
 * // En el botón:
 * <Button disabled={!hasChanges}>Guardar</Button>
 */
export interface UseHasChangesResult<T> {
  /** Indica si el estado actual difiere del original */
  hasChanges: boolean;
  /** Establece el estado original para comparación */
  setOriginal: (value: T) => void;
  /** Obtiene el estado original actual */
  getOriginal: () => T | undefined;
  /** Resetea el original a undefined */
  resetOriginal: () => void;
}

export function useHasChanges<T>(currentState: T): UseHasChangesResult<T> {
  const originalRef = useRef<T | undefined>(undefined);

  const setOriginal = useCallback((value: T) => {
    originalRef.current = structuredClone(value);
  }, []);

  const getOriginal = useCallback(() => {
    return originalRef.current;
  }, []);

  const resetOriginal = useCallback(() => {
    originalRef.current = undefined;
  }, []);

  const hasChanges = useMemo(() => {
    if (originalRef.current === undefined) return false;

    try {
      const currentJson = JSON.stringify(currentState);
      const originalJson = JSON.stringify(originalRef.current);
      return currentJson !== originalJson;
    } catch {
      // Si no se puede serializar, asumir que hay cambios
      return true;
    }
  }, [currentState]);

  return {
    hasChanges,
    setOriginal,
    getOriginal,
    resetOriginal,
  };
}
