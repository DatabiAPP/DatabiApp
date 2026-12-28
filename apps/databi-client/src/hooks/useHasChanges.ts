'use client';

import { useMemo, useRef, useCallback, useState } from 'react';

function areValuesEqual(left: unknown, right: unknown, seen = new WeakMap<object, object>()): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }
  if (left instanceof Date || right instanceof Date) {
    return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
  }
  if (seen.get(left) === right) return true;
  seen.set(left, right);

  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
      return false;
    }
    for (let i = 0; i < left.length; i += 1) {
      if (!areValuesEqual(left[i], right[i], seen)) return false;
    }
    return true;
  }

  const leftObj = left as Record<string, unknown>;
  const rightObj = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftObj);
  const rightKeys = Object.keys(rightObj);
  if (leftKeys.length !== rightKeys.length) return false;
  for (let i = 0; i < leftKeys.length; i += 1) {
    const key = leftKeys[i];
    if (!Object.prototype.hasOwnProperty.call(rightObj, key)) return false;
    if (!areValuesEqual(leftObj[key], rightObj[key], seen)) return false;
  }
  return true;
}

/**
 * Hook reutilizable para detectar si hay cambios entre un estado actual y un estado original.
 * Usa comparación estructural recursiva sin serializar JSON en cada pulsación.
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
  const [originalVersion, setOriginalVersion] = useState(0);

  const setOriginal = useCallback((value: T) => {
    originalRef.current = structuredClone(value);
    setOriginalVersion((version) => version + 1);
  }, []);

  const getOriginal = useCallback(() => {
    return originalRef.current;
  }, []);

  const resetOriginal = useCallback(() => {
    originalRef.current = undefined;
    setOriginalVersion((version) => version + 1);
  }, []);

  const hasChanges = useMemo(() => {
    void originalVersion;
    if (originalRef.current === undefined) return false;
    return !areValuesEqual(currentState, originalRef.current);
  }, [currentState, originalVersion]);

  return {
    hasChanges,
    setOriginal,
    getOriginal,
    resetOriginal,
  };
}
