'use client';

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { withMinDelay } from '@/hooks/useMinDelay';
import { normalizeError } from '@/utils/errorNormalizer';
import { getLocaleTexts } from '@/i18n';

export enum EntityMutationStatusEnum {
  idle = 'idle',
  saving = 'saving',
  success = 'success',
  error = 'error',
}

export interface UseEntityMutationOptions<TArgs extends unknown[], TResult> {
  mutationFn: (...args: TArgs) => Promise<TResult>;
  onSuccess: (result: TResult) => void;
  messages: { success: string; error: string };
}

export interface UseEntityMutationResult<TArgs extends unknown[], TResult> {
  status: EntityMutationStatusEnum;
  mutate: (...args: TArgs) => Promise<TResult | null>;
  reset: () => void;
}

/**
 * Generaliza el patrón "crear/actualizar" compartido por los hooks CRUD de
 * fuentes de datos (`useSaveDataSource`, `useUpdateDataSource`): estado
 * idle/saving/success/error, delay mínimo de UX, toast y manejo del error
 * "payload too large".
 */
export function useEntityMutation<TArgs extends unknown[], TResult>({
  mutationFn,
  onSuccess,
  messages,
}: UseEntityMutationOptions<TArgs, TResult>): UseEntityMutationResult<TArgs, TResult> {
  const [status, setStatus] = useState<EntityMutationStatusEnum>(EntityMutationStatusEnum.idle);
  const locale = getLocaleTexts();

  const mutate = useCallback(
    async (...args: TArgs): Promise<TResult | null> => {
      setStatus(EntityMutationStatusEnum.saving);

      try {
        const result = await withMinDelay(mutationFn(...args));
        onSuccess(result);

        setStatus(EntityMutationStatusEnum.success);
        toast.success(messages.success, { duration: 3000 });

        return result;
      } catch (error: unknown) {
        const normalized = normalizeError(error);
        const errorMessage =
          normalized.type === 'payload_too_large'
            ? locale.common.errors.payloadTooLarge
            : error instanceof Error
              ? error.message
              : messages.error;

        setStatus(EntityMutationStatusEnum.error);
        toast.error(errorMessage, { duration: 5000 });

        return null;
      }
    },
    [mutationFn, onSuccess, messages, locale]
  );

  const reset = useCallback(() => {
    setStatus(EntityMutationStatusEnum.idle);
  }, []);

  return { status, mutate, reset };
}
