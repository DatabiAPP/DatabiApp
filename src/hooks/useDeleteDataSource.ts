'use client';
// HAY que revisar el delete y actualziar este hook.
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { deleteExternalDb } from '@/api/externalDbService';
import { removeDataSource } from '@/store/dataSourceSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { withMinDelay } from '@/hooks/useMinDelay';
import { getLocaleTexts } from '@/i18n';

export function useDeleteDataSource() {
  const [status, setStatus] = useState<'idle' | 'deleting' | 'done' | 'error'>('idle');
  const dispatch = useAppDispatch();
  const locale = getLocaleTexts();
  const messages = locale.pages?.dataSources?.modal?.saveMessages;

  const remove = useCallback(
    async (id: string) => {
      // Optimistically remove from client
      dispatch(removeDataSource(id));
      setStatus('deleting');

      try {
        // call API but do not block UI; ensure minimal delay for UX
        await withMinDelay(deleteExternalDb(id));
        setStatus('done');
        toast.success(messages?.updateSuccess ?? 'Fuente eliminada', { duration: 3000 });
      } catch (err) {
        setStatus('error');
        toast.error(messages?.updateError ?? 'Error eliminando fuente', { duration: 5000 });
      }
    },
    [dispatch, messages]
  );

  return { status, remove };
}
