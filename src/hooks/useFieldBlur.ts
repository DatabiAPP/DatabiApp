import { useCallback, useEffect, useRef } from 'react';
import { TIMING } from '@/config/timing';

/**
 * Hook genérico para validar un campo:
 * - onBlur: valida inmediatamente al perder foco
 * - onDebouncedChange: valida tras VALIDATION_DEBOUNCE_MS ms sin escribir
 * - validate: función para validar manualmente
 */
export function useFieldBlur(
  field: string,
  value: string,
  validator: (v: string) => string | null,
  setError: (e: string | null) => void,
  setErrorFields: React.Dispatch<React.SetStateAction<Set<string>>>
) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const validate = useCallback(
    (v: string) => {
      // Don't validate if field is empty (let fieldValidation handle that)
      if (!v) {
        setError(null);
        setErrorFields((prev) => {
          const next = new Set(prev);
          next.delete(field);
          return next;
        });
        return;
      }
      
      const err = validator(v);
      setError(err);
      setErrorFields((prev) => {
        const next = new Set(prev);
        if (err) next.add(field);
        else next.delete(field);
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [field, validator, setError, setErrorFields]
  );

  const onBlur = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    validate(value);
  }, [value, validate]);

  const onDebouncedChange = useCallback(
    (v: string) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        validate(v);
      }, TIMING.SEARCH_DEBOUNCE_MS);
    },
    [validate]
  );

  // Limpiar timer al desmontar
  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return { onBlur, onDebouncedChange, validate };
}
