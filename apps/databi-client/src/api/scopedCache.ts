'use client';

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

type InFlightEntry<T> = {
  promise: Promise<T>;
  controller: AbortController;
  refCount: number;
  settled: boolean;
  abortTimer?: ReturnType<typeof setTimeout>;
};

export const AUTHZ_CACHE_TTL_MS = 15 * 60_000;
const DEFAULT_TTL_MS = 30_000;
// Short grace window so React StrictMode unmount/remount or sibling swaps reuse
// the in-flight request instead of aborting and immediately re-issuing it.
const ABORT_GRACE_MS = 50;

const valueCache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, InFlightEntry<unknown>>();
const keyListeners = new Map<string, Set<() => void>>();

function notifyCacheListeners(key?: string): void {
  if (key === undefined) {
    for (const listeners of keyListeners.values()) {
      for (const listener of listeners) listener();
    }
    return;
  }
  const exact = keyListeners.get(key);
  if (exact) {
    for (const listener of exact) listener();
  }
}

export function subscribeScopedCache(key: string, listener: () => void): () => void {
  let set = keyListeners.get(key);
  if (!set) {
    set = new Set();
    keyListeners.set(key, set);
  }
  set.add(listener);
  return () => {
    const current = keyListeners.get(key);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) keyListeners.delete(key);
  };
}

export function peekScopedCached<T>(key: string, includeStale = false): T | undefined {
  const cached = valueCache.get(key);
  if (!cached) return undefined;
  if (!includeStale && cached.expiresAt <= Date.now()) {
    return undefined;
  }
  return cached.value as T;
}

export function isScopedCacheFresh(key: string): boolean {
  const cached = valueCache.get(key);
  return Boolean(cached && cached.expiresAt > Date.now());
}

function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error) return reason;
  const error = new Error(typeof reason === 'string' ? reason : 'The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

/**
 * Ref-counted, abort-isolated scoped GET deduplication + short TTL cache.
 *
 * - Concurrent callers sharing the same `key` share one upstream request.
 * - If one caller aborts its `signal`, only its own promise rejects and its
 *   ref-count decrements; the upstream request is aborted ONLY when refCount hits 0.
 * - Purged synchronously on session/tenant transitions via `clearScopedCache()`.
 */
export function getScopedCached<T>(
  key: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: { signal?: AbortSignal; ttlMs?: number; namespace?: string; maxEntries?: number } = {}
): Promise<T> {
  const { signal, ttlMs = DEFAULT_TTL_MS, namespace, maxEntries } = options;

  if (signal?.aborted) {
    return Promise.reject(createAbortError(signal.reason));
  }

  const cached = valueCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    // Promote hit to most-recently-used position for bounded namespaces.
    if (namespace && maxEntries) {
      valueCache.delete(key);
      valueCache.set(key, cached);
    }
    return Promise.resolve(cached.value as T);
  }
  if (cached) {
    valueCache.delete(key);
  }

  let entry = inFlight.get(key) as InFlightEntry<T> | undefined;
  if (!entry) {
    const controller = new AbortController();
    const created: InFlightEntry<T> = {
      promise: Promise.resolve(undefined as T),
      controller,
      refCount: 0,
      settled: false,
    };
    const clearAbortTimer = () => {
      if (created.abortTimer !== undefined) {
        clearTimeout(created.abortTimer);
        created.abortTimer = undefined;
      }
    };
    created.promise = fetcher(controller.signal)
      .then((value) => {
        created.settled = true;
        clearAbortTimer();
        if (inFlight.get(key) === created) {
          inFlight.delete(key);
          if (ttlMs > 0) {
            if (namespace && maxEntries && maxEntries > 0) {
              valueCache.delete(key);
              const matchingKeys: string[] = [];
              for (const existingKey of valueCache.keys()) {
                if (existingKey.startsWith(namespace)) matchingKeys.push(existingKey);
              }
              const excess = matchingKeys.length - (maxEntries - 1);
              for (let i = 0; i < excess; i += 1) {
                valueCache.delete(matchingKeys[i]!);
              }
            }
            valueCache.set(key, { value, expiresAt: Date.now() + ttlMs });
            notifyCacheListeners(key);
          }
        }
        return value;
      })
      .catch((error: unknown) => {
        created.settled = true;
        clearAbortTimer();
        if (inFlight.get(key) === created) {
          inFlight.delete(key);
        }
        throw error;
      });
    inFlight.set(key, created as InFlightEntry<unknown>);
    entry = created;
  }

  const activeEntry = entry;
  if (activeEntry.abortTimer !== undefined) {
    clearTimeout(activeEntry.abortTimer);
    activeEntry.abortTimer = undefined;
  }
  activeEntry.refCount += 1;

  return new Promise<T>((resolve, reject) => {
    let detached = false;

    const detach = () => {
      if (detached) return;
      detached = true;
      signal?.removeEventListener('abort', onAbort);
      activeEntry.refCount = Math.max(0, activeEntry.refCount - 1);
    };

    const onAbort = () => {
      detach();
      if (activeEntry.refCount === 0 && !activeEntry.settled && activeEntry.abortTimer === undefined) {
        const abortReason = signal?.reason;
        activeEntry.abortTimer = setTimeout(() => {
          activeEntry.abortTimer = undefined;
          if (activeEntry.refCount === 0 && !activeEntry.settled) {
            if (inFlight.get(key) === activeEntry) {
              inFlight.delete(key);
            }
            activeEntry.controller.abort(abortReason);
          }
        }, ABORT_GRACE_MS);
      }
      reject(createAbortError(signal?.reason));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    activeEntry.promise.then(
      (value) => {
        if (detached) return;
        detach();
        resolve(value);
      },
      (error: unknown) => {
        if (detached) return;
        detach();
        reject(error);
      }
    );
  });
}

export function invalidateScopedCache(keyOrPrefix: string): void {
  const changedKeys: string[] = [];
  for (const key of valueCache.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      valueCache.delete(key);
      changedKeys.push(key);
    }
  }
  for (const key of keyListeners.keys()) {
    if ((key === keyOrPrefix || key.startsWith(keyOrPrefix)) && !changedKeys.includes(key)) {
      changedKeys.push(key);
    }
  }
  for (const [key, entry] of inFlight.entries()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      if (entry.abortTimer !== undefined) {
        clearTimeout(entry.abortTimer);
        entry.abortTimer = undefined;
      }
      inFlight.delete(key);
    }
  }
  for (const key of changedKeys) {
    notifyCacheListeners(key);
  }
}

export function clearScopedCache(): void {
  valueCache.clear();
  for (const entry of inFlight.values()) {
    if (entry.abortTimer !== undefined) {
      clearTimeout(entry.abortTimer);
      entry.abortTimer = undefined;
    }
    if (!entry.settled) {
      entry.controller.abort('scope-cleared');
    }
  }
  inFlight.clear();
  notifyCacheListeners();
}
