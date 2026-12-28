'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type {
  AuthorizationAction,
  AuthorizationResource,
  AuthorizationRoleKey,
  CompanyPermissionsResponse,
  EffectivePermission,
} from '@ikxvxn/databi-sharedtypes';
import { getCompanyPermissions } from '@/api/authorizationService';
import {
  AUTHZ_CACHE_TTL_MS,
  getScopedCached,
  isScopedCacheFresh,
  peekScopedCached,
  subscribeScopedCache,
} from '@/api/scopedCache';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId, selectSession } from '@/store/authSlice';
import { selectAuthzInvalidationTick } from '@/store/authzSlice';

export type CompanyPermissionsStatus = 'idle' | 'loading' | 'ready' | 'error';

interface CompanyPermissionsErrorState {
  scopeKey: string;
  error: unknown;
}

const EMPTY_PERMISSIONS: readonly EffectivePermission[] = [];
const NOOP_UNSUBSCRIBE = () => undefined;

export function useCompanyPermissions() {
  const session = useAppSelector(selectSession);
  const companyId = useAppSelector(selectCurrentCompanyId);
  const authzInvalidationTick = useAppSelector(selectAuthzInvalidationTick);
  const userId = session?.user.id ?? null;
  const sessionKey = session?.expiresAt ?? null;
  const scopeKey =
    userId && sessionKey && companyId
      ? JSON.stringify([userId, sessionKey, companyId])
      : null;
  const cacheKey = scopeKey ? `company-permissions:${scopeKey}` : '';

  const cachedResponse = useSyncExternalStore(
    useCallback(
      (listener) => (cacheKey ? subscribeScopedCache(cacheKey, listener) : NOOP_UNSUBSCRIBE),
      [cacheKey]
    ),
    () => (cacheKey ? peekScopedCached<CompanyPermissionsResponse>(cacheKey) ?? null : null),
    () => null
  );

  const [errorState, setErrorState] = useState<CompanyPermissionsErrorState | null>(null);
  const validCached =
    cachedResponse && cachedResponse.companyId === companyId ? cachedResponse : null;
  const activeError =
    !validCached && errorState?.scopeKey === scopeKey ? errorState.error : null;

  const status: CompanyPermissionsStatus = !scopeKey
    ? 'idle'
    : validCached
      ? 'ready'
      : activeError !== null
        ? 'error'
        : 'loading';
  const permissions = validCached ? validCached.permissions : EMPTY_PERMISSIONS;
  const roleKey: AuthorizationRoleKey | null = validCached ? validCached.roleKey ?? null : null;
  const error = activeError;

  useEffect(() => {
    if (!cacheKey || !scopeKey || !companyId || !userId || !sessionKey) {
      setErrorState(null);
      return;
    }
    if (isScopedCacheFresh(cacheKey)) {
      return;
    }

    const controller = new AbortController();
    setErrorState((current) => (current?.scopeKey === scopeKey ? null : current));
    getScopedCached(
      cacheKey,
      (signal) => getCompanyPermissions(companyId, signal),
      { signal: controller.signal, ttlMs: AUTHZ_CACHE_TTL_MS }
    )
      .then(response => {
        if (controller.signal.aborted) return;
        if (response.companyId !== companyId) {
          throw new Error('Effective permissions response company does not match the request');
        }
        setErrorState(null);
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setErrorState({ scopeKey, error: requestError });
      });

    return () => controller.abort();
  }, [authzInvalidationTick, cacheKey, companyId, scopeKey, sessionKey, userId]);

  const hasPermission = useCallback(
    (resource: AuthorizationResource, action: AuthorizationAction) =>
      status === 'ready' &&
      permissions.some(
        permission => permission.resource === resource && permission.action === action
      ),
    [permissions, status]
  );

  return { companyId, userId, status, roleKey, permissions, error, hasPermission };
}
