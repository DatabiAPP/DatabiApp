'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { deleteVirtualParam } from '@/api/virtualParamService';
import { removeParameter } from '@/store/parameterSlice';
import { useAppDispatch } from '@/hooks/useStore';
import { withMinDelay } from '@/hooks/useMinDelay';
import { getLocaleTexts } from '@/i18n';

export function useDeleteParameter() {
  const [status, setStatus] = useState<'idle' | 'deleting' | 'done' | 'error'>('idle');
  const dispatch = useAppDispatch();
  const locale = getLocaleTexts();
  const page = locale.pages.parameters;

  const remove = useCallback(
    async (id: string) => {
      dispatch(removeParameter(id));
      setStatus('deleting');
      try {
        await withMinDelay(deleteVirtualParam(id));
        setStatus('done');
        toast.success('Parámetro eliminado', { duration: 3000 });
      } catch {
        setStatus('error');
        toast.error('Error al eliminar el parámetro', { duration: 5000 });
      }
    },
    [dispatch]
  );

  return { status, remove };
}
