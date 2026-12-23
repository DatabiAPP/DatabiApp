import { useEffect, useState } from 'react';
import { fetchParamSuggestions } from '@/api/tableDataService';

interface Options {
  externalDbId?: string;
  tableName?: string;
  paramName?: string;
  search?: string;
  enabled?: boolean;
}

export function useParamSuggestions({
  externalDbId,
  tableName,
  paramName,
  search = '',
  enabled = false,
}: Options) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled || !externalDbId || !tableName || !paramName) {
      setSuggestions((current) => current.length === 0 ? current : []);
      setLoading((current) => current ? false : current);
      setError((current) => current ? false : current);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(false);
      void fetchParamSuggestions(externalDbId, tableName, paramName, search, 20, controller.signal)
        .then(setSuggestions)
        .catch((requestError: unknown) => {
          if (controller.signal.aborted) return;
          setSuggestions([]);
          setError(true);
          console.error(
            '[useParamSuggestions] No se pudieron cargar las sugerencias',
            requestError
          );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [enabled, externalDbId, tableName, paramName, search]);

  return { suggestions, loading, error };
}
