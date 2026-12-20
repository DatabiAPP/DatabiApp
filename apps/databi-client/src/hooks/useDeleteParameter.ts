'use client';

import { deleteVirtualParam } from '@/api/virtualParamService';
import { addParameter, removeParameter } from '@/store/parameterSlice';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { useDeleteEntity } from '@/hooks/useDeleteEntity';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';

export function useDeleteParameter() {
  const dispatch = useAppDispatch();
  const items = useAppSelector((state) => state.parameter.items);
  const messages = getLocaleTexts().pages.parameters.deleteMessages;

  return useDeleteEntity<VirtualParam>({
    items,
    getId: (item) => item.id,
    deleteFn: deleteVirtualParam,
    onRemove: (id) => dispatch(removeParameter(id)),
    onRestore: (item) => dispatch(addParameter(item)),
    messages,
  });
}
