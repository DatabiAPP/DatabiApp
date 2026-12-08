'use client';

import { useCallback, useEffect, useState } from 'react';

const MAX_CACHED_QUERIES = 8;

interface ScopedQuery<T> {
  key: string;
  scope: string;
  load: (signal: AbortSignal) => Promise<T>;
}

interface QueryState<T> {
  scope: string;
  epoch: number;
  cache: Record<string, T>;
  request?: { key: string; status: 'loading' | 'ready' | 'error' };
  last?: T;
}

function cacheResult<T>(cache: Record<string, T>, key: string, data: T) {
  return Object.fromEntries(
    Object.entries({ ...cache, [key]: data }).slice(-MAX_CACHED_QUERIES)
  );
}

export function useScopedQuery<T>({ key, scope, load }: ScopedQuery<T>) {
  const [state, setState] = useState<QueryState<T>>({ scope, epoch: 0, cache: {} });
  if (state.scope !== scope) {
    setState({ scope, epoch: state.epoch + 1, cache: {} });
  }
  const current = state.scope === scope ? state : undefined;
  const cached = current && Object.hasOwn(current.cache, key);
  const epoch = state.epoch;

  useEffect(() => {
    if (!key) return;
    if (cached) {
      setState(previous => ({ ...previous, last: previous.cache[key] }));
      return;
    }
    const controller = new AbortController();
    setState(previous => ({ ...previous, request: { key, status: 'loading' } }));
    load(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setState(previous => previous.epoch === epoch ? {
        ...previous,
        cache: cacheResult(previous.cache, key, data),
        last: data,
        request: { key, status: 'ready' },
      } : previous);
    }).catch(() => {
      if (controller.signal.aborted) return;
      setState(previous => previous.epoch === epoch
        ? { ...previous, request: { key, status: 'error' } }
        : previous);
    });
    return () => controller.abort();
  }, [key, scope, cached, load, epoch]);

  const invalidate = useCallback(() => {
    setState(previous => ({
      ...previous, cache: {}, request: undefined, epoch: previous.epoch + 1,
    }));
  }, []);

  const setData = useCallback((data: T) => {
    if (!key) return;
    setState(previous => previous.epoch === epoch && previous.scope === scope ? {
      ...previous,
      cache: cacheResult(previous.cache, key, data),
      last: data,
      request: { key, status: 'ready' },
    } : previous);
  }, [key, scope, epoch]);

  const status = !key ? 'idle' : cached ? 'ready'
    : current?.request?.key === key ? current.request.status : 'loading';
  const data = !key ? undefined : cached ? current?.cache[key]
    : status === 'loading' ? current?.last : undefined;
  return { status, data, invalidate, setData };
}
