'use client';

import { useCallback, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAppSelector } from './useStore';
import { selectCurrentCompanyId } from '@/store/authSlice';

export type DeleteEntityStatus = 'idle' | 'deleting' | 'done' | 'error';

export interface UseDeleteEntityOptions<T> {
  items: T[];
  getId: (item: T) => string;
  deleteFn: (id: string) => Promise<unknown>;
  onRemove: (id: string) => void;
  onRestore: (item: T) => void;
  messages: { success: string; error: string };
}

export interface UseDeleteEntityResult {
  status: DeleteEntityStatus;
  remove: (id: string) => Promise<void>;
}

/**
 * Generaliza el patrón "eliminar con borrado optimista" compartido por
 * `useDeleteDataSource` y `useDeleteParameter`: quita el item del store de
 * inmediato y lo restaura si la llamada al backend falla.
 */
export function useDeleteEntity<T>({
  items,
  getId,
  deleteFn,
  onRemove,
  onRestore,
  messages,
}: UseDeleteEntityOptions<T>): UseDeleteEntityResult {
  const [status, setStatus] = useState<DeleteEntityStatus>('idle');
  const currentCompanyId = useAppSelector(selectCurrentCompanyId);
  const currentCompanyIdRef = useRef(currentCompanyId);
  currentCompanyIdRef.current = currentCompanyId;
  const pendingCountRef = useRef(0);

  const remove = useCallback(
    async (id: string) => {
      const removedItem = items.find((item) => getId(item) === id);
      const companyIdAtStart = currentCompanyIdRef.current;

      // Borrado optimista
      onRemove(id);
      pendingCountRef.current += 1;
      setStatus('deleting');

      try {
        await deleteFn(id);
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
        if (pendingCountRef.current === 0) setStatus('done');
        toast.success(messages.success, { duration: 3000 });
      } catch {
        // Revertir el borrado optimista solo si seguimos en la misma empresa
        if (removedItem && currentCompanyIdRef.current === companyIdAtStart) {
          onRestore(removedItem);
        }
        pendingCountRef.current = Math.max(0, pendingCountRef.current - 1);
        if (pendingCountRef.current === 0) setStatus('error');
        toast.error(messages.error, { duration: 5000 });
      }
    },
    [items, getId, deleteFn, onRemove, onRestore, messages]
  );

  return { status, remove };
}
