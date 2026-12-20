'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { withMinDelay } from '@/hooks/useMinDelay';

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

  const remove = useCallback(
    async (id: string) => {
      const removedItem = items.find((item) => getId(item) === id);

      // Borrado optimista
      onRemove(id);
      setStatus('deleting');

      try {
        await withMinDelay(deleteFn(id));
        setStatus('done');
        toast.success(messages.success, { duration: 3000 });
      } catch {
        // Revertir el borrado optimista: la eliminación falló en el backend
        if (removedItem) onRestore(removedItem);
        setStatus('error');
        toast.error(messages.error, { duration: 5000 });
      }
    },
    [items, getId, deleteFn, onRemove, onRestore, messages]
  );

  return { status, remove };
}
