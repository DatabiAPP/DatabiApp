import { useEffect, useState } from 'react';
import { fetchParamSuggestions } from '@/api/tableDataService';

interface Options {
  externalDbId?: string;
  tableName?: string;
  paramName?: string;
  search?: string;
  enabled?: boolean;
  preloadedSuggestions?: string[];
}

const MAX_SUGGESTIONS_CACHE_ENTRIES = 100;
const PARAM_SUGGESTIONS_TTL_MS = 60_000;
const paramSuggestionsCache = new Map<string, { values: string[]; cachedAt: number }>();

function getFreshCachedSuggestions(cacheKey: string): string[] | undefined {
  const entry = paramSuggestionsCache.get(cacheKey);
  if (!entry) return undefined;
  if (Date.now() - entry.cachedAt > PARAM_SUGGESTIONS_TTL_MS) {
    paramSuggestionsCache.delete(cacheKey);
    return undefined;
  }
  return entry.values;
}

function buildSuggestionsCacheKey(
  externalDbId: string,
  tableName: string,
  paramName: string,
  search: string
): string {
  return `${externalDbId}::${tableName}::${paramName}::${search.trim().toLowerCase()}`;
}

export async function preloadParamSuggestions(
  externalDbId: string,
  tableName: string,
  paramName: string,
  search = '',
  limit = 20,
  signal?: AbortSignal
): Promise<string[]> {
  const cacheKey = buildSuggestionsCacheKey(externalDbId, tableName, paramName, search);
  const cached = getFreshCachedSuggestions(cacheKey);
  if (cached) return cached;

  const values = await fetchParamSuggestions(
    externalDbId,
    tableName,
    paramName,
    search,
    limit,
    signal
  );
  if (paramSuggestionsCache.size >= MAX_SUGGESTIONS_CACHE_ENTRIES) {
    const oldestKey = paramSuggestionsCache.keys().next().value;
    if (oldestKey !== undefined) paramSuggestionsCache.delete(oldestKey);
  }
  paramSuggestionsCache.set(cacheKey, { values, cachedAt: Date.now() });
  return values;
}

export function clearParamSuggestionsCache(): void {
  paramSuggestionsCache.clear();
}

export function useParamSuggestions({
  externalDbId,
  tableName,
  paramName,
  search = '',
  enabled = false,
  preloadedSuggestions,
}: Options) {
  const trimmedSearch = search.trim();
  const cacheKey =
    externalDbId && tableName && paramName
      ? buildSuggestionsCacheKey(externalDbId, tableName, paramName, search)
      : '';
  const initialCached =
    (trimmedSearch === '' && preloadedSuggestions ? preloadedSuggestions : undefined) ??
    (cacheKey ? getFreshCachedSuggestions(cacheKey) : undefined);

  const [suggestions, setSuggestions] = useState<string[]>(initialCached ?? []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (trimmedSearch === '' && preloadedSuggestions) {
      setSuggestions(preloadedSuggestions);
      setLoading(false);
      setError(false);
      return;
    }

    if (!enabled || !externalDbId || !tableName || !paramName) {
      setSuggestions((current) => current.length === 0 ? current : []);
      setLoading((current) => current ? false : current);
      setError((current) => current ? false : current);
      return;
    }

    const cached = getFreshCachedSuggestions(cacheKey);
    if (cached) {
      setSuggestions(cached);
      setLoading(false);
      setError(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(false);
      void preloadParamSuggestions(externalDbId, tableName, paramName, search, 20, controller.signal)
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
  }, [cacheKey, enabled, externalDbId, paramName, preloadedSuggestions, search, tableName, trimmedSearch]);

  return { suggestions, loading, error };
}
