'use client';

import { useEffect, useRef } from 'react';

export interface UseEntityEditPrefillOptions {
  /** Si es true, no vuelve a ejecutar `applyPrefill` una vez que ya corrió una vez. */
  guardAfterFirstRun?: boolean;
  /** Si es true, reinicia el flag de "ya pre-llenado" cuando el modal se cierra (`open === false`). */
  resetOnClose?: boolean;
}

/**
 * Generaliza el patrón "pre-llenar formulario al abrir un modal en modo Edit"
 * compartido por `useEditDataPrefill` y `useParameterEditPrefill`. La lógica de
 * qué campos llenar y desde qué entidad queda en `applyPrefill`, que puede
 * devolver `false` para indicar que el pre-llenado no debe marcarse como
 * completo todavía (p. ej. si faltan datos relacionados).
 */
export function useEntityEditPrefill<TEntity, TSetters>(
  isEditMode: boolean,
  entity: TEntity | undefined,
  open: boolean,
  setters: TSetters,
  applyPrefill: (entity: TEntity, setters: TSetters) => boolean | void,
  options?: UseEntityEditPrefillOptions
) {
  const { guardAfterFirstRun = false, resetOnClose = false } = options ?? {};
  const prefilledRef = useRef(false);

  useEffect(() => {
    if (resetOnClose && !open) {
      prefilledRef.current = false;
    }
  }, [open, resetOnClose]);

  useEffect(() => {
    if (!isEditMode || !entity || !open) return;
    if (guardAfterFirstRun && prefilledRef.current) return;

    const completed = applyPrefill(entity, setters);
    if (completed !== false) {
      prefilledRef.current = true;
    }
  }, [isEditMode, entity, open, setters, applyPrefill, guardAfterFirstRun]);

  return prefilledRef;
}
