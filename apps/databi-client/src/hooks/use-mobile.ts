import * as React from 'react';

const MOBILE_BREAKPOINT = 768;

type MediaStore = {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => boolean;
};

const mediaStores = new Map<number, MediaStore>();

function getMediaStore(breakpoint: number): MediaStore {
  const existing = mediaStores.get(breakpoint);
  if (existing) return existing;

  const query = `(max-width: ${breakpoint - 1}px)`;
  let activeMql: MediaQueryList | null = null;
  const listeners = new Set<() => void>();
  const handleChange = () => {
    listeners.forEach((listener) => listener());
  };

  const store: MediaStore = {
    subscribe: (listener) => {
      if (listeners.size === 0 && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        activeMql = window.matchMedia(query);
        activeMql.addEventListener('change', handleChange);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && activeMql) {
          activeMql.removeEventListener('change', handleChange);
          activeMql = null;
        }
      };
    },
    getSnapshot: () => {
      if (activeMql) return activeMql.matches;
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
      return window.matchMedia(query).matches;
    },
  };

  mediaStores.set(breakpoint, store);
  return store;
}

const getServerSnapshot = () => false;

export function useIsMobile(breakpoint = MOBILE_BREAKPOINT) {
  const store = getMediaStore(breakpoint);
  return React.useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot);
}
