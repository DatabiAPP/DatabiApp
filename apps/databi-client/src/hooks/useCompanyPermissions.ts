'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AuthorizationAction,
  AuthorizationResource,
  EffectivePermission,
} from '@ikxvxn/databi-sharedtypes';
import { getCompanyPermissions } from '@/api/authorizationService';
import { useAppSelector } from '@/hooks/useStore';
import { selectCurrentCompanyId, selectSession } from '@/store/authSlice';

export type CompanyPermissionsStatus = 'idle' | 'loading' | 'ready' | 'error';

interface CompanyPermissionsState {
  scopeKey: string;
  status: Exclude<CompanyPermissionsStatus, 'idle'>;
  permissions: readonly EffectivePermission[];
  error?: unknown;
}

const EMPTY_PERMISSIONS: readonly EffectivePermission[] = [];

export function useCompanyPermissions() {
  const session = useAppSelector(selectSession);
  const companyId = useAppSelector(selectCurrentCompanyId);
  const userId = session?.user.id ?? null;
  const sessionKey = session?.expiresAt ?? null;
  const scopeKey =
    userId && sessionKey && companyId
      ? JSON.stringify([userId, sessionKey, companyId])
      : null;
  const [state, setState] = useState<CompanyPermissionsState | null>(null);
  const currentState = state?.scopeKey === scopeKey ? state : null;
  const status: CompanyPermissionsStatus = !scopeKey
    ? 'idle'
    : currentState?.status ?? 'loading';
  const permissions =
    currentState?.status === 'ready' ? currentState.permissions : EMPTY_PERMISSIONS;
  const error = currentState?.status === 'error' ? currentState.error : null;

  useEffect(() => {
    if (!scopeKey || !companyId || !userId || !sessionKey) {
      setState(null);
      return;
    }

    const controller = new AbortController();
    setState({
      scopeKey,
      status: 'loading',
      permissions: EMPTY_PERMISSIONS,
    });
    getCompanyPermissions(companyId, controller.signal)
      .then(response => {
        if (controller.signal.aborted) return;
        if (response.companyId !== companyId) {
          throw new Error('Effective permissions response company does not match the request');
        }
        setState({
          scopeKey,
          status: 'ready',
          permissions: response.permissions,
        });
      })
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          scopeKey,
          status: 'error',
          permissions: EMPTY_PERMISSIONS,
          error: requestError,
        });
      });

    return () => controller.abort();
  }, [companyId, scopeKey, sessionKey, userId]);

  const hasPermission = useCallback(
    (resource: AuthorizationResource, action: AuthorizationAction) =>
      status === 'ready' &&
      permissions.some(
        permission => permission.resource === resource && permission.action === action
      ),
    [permissions, status]
  );

  return { companyId, userId, status, permissions, error, hasPermission };
}
