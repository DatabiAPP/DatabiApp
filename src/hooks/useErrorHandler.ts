'use client';

import { useCallback, useState } from 'react';
import { normalizeError, type ErrorType } from '@/utils/errorNormalizer';
import { getLocaleTexts } from '@/i18n';

interface UseErrorHandlerOptions {
  defaultErrorKey?: keyof typeof getLocaleTexts().common.errors;
}

/**
 * Hook para manejar y normalizar errores de forma consistente
 *
 * @example
 * const { error, handleError, clearError, getErrorMessage } = useErrorHandler();
 *
 * try {
 *   await someAPI();
 * } catch (err) {
 *   handleError(err, 'custom_key');
 * }
 */
export function useErrorHandler(options?: UseErrorHandlerOptions) {
  const [error, setError] = useState<string | null>(null);
  const [errorType, setErrorType] = useState<ErrorType | null>(null);
  const t = getLocaleTexts();

  const clearError = useCallback(() => {
    setError(null);
    setErrorType(null);
  }, []);

  const getErrorMessage = useCallback(
    (type: ErrorType, customMessage?: string): string => {
      // Primero intenta obtener mensaje del tipo de error
      const errorMap: Record<ErrorType, string> = {
        server_unavailable: t.common.errors.serverUnavailable || 'Servidor no disponible',
        network: t.common.errors.networkError || 'Error de conexión',
        auth: t.common.errors.unauthorized || 'No autorizado',
        validation: t.common.errors.validationFailed || 'Validación fallida',
        generic: t.common.errors.unknown || 'Error desconocido',
      };

      return customMessage || errorMap[type] || errorMap.generic;
    },
    [t]
  );

  const handleError = useCallback(
    (err: unknown, customMessage?: string) => {
      const normalized = normalizeError(err);
      const message = customMessage || getErrorMessage(normalized.type, normalized.message);

      setErrorType(normalized.type);
      setError(message);
    },
    [getErrorMessage]
  );

  const handleErrorWithType = useCallback(
    (err: unknown, type: ErrorType, fallbackMessage?: string) => {
      const normalized = normalizeError(err);
      const message = fallbackMessage || getErrorMessage(normalized.type, normalized.message);

      setErrorType(type);
      setError(message);
    },
    [getErrorMessage]
  );

  return {
    error,
    errorType,
    clearError,
    handleError,
    handleErrorWithType,
    getErrorMessage,
    isNetworkError: errorType === 'server_unavailable' || errorType === 'network',
  };
}
