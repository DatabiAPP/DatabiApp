'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from './useStore';
import {
  clearSession,
  selectIsAuthenticated,
  setSession,
  setSelectedCompany,
} from '@/store/authSlice';
import { getSession } from '@/api/authService';

const SESSION_CHECK_RETRIES = 3;
const SESSION_RETRY_DELAY_MS = 1500;
const SESSION_NETWORK_RETRIES = 3;

/**
 * Hook para sincronizar la sesión cuando carga la app.
 * Verifica GET /auth/session (usa la cookie HttpOnly de sesión).
 * Si hay sesión válida, actualiza el estado Redux y selecciona la empresa activa.
 *
 * Casos:
 * - 1 empresa → selecciona directamente y deja al usuario donde está.
 * - >1 empresa → redirige a /login/select-business para que elija.
 * - 0 empresas → redirige a /login/select-business para que cree una.
 *
 * Debe ejecutarse en un componente raíz que envuelva toda la app
 * (e.g., ReduxProvider o layout.tsx).
 *
 * @example
 * export default function RootLayout() {
 *   useInitialSessionSync();
 *   return <>{children}</>;
 * }
 */
export function useInitialSessionSync() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  useEffect(() => {
    if (isAuthenticated) return;
    let cancelled = false;
    let retryTimer: number | undefined;
    let unauthenticatedChecks = 0;
    let networkFailures = 0;

    const retry = () => {
      if (!cancelled) {
        retryTimer = window.setTimeout(syncSession, SESSION_RETRY_DELAY_MS);
      }
    };

    async function syncSession() {
      try {
        const response = await getSession();
        if (response?.session) {
          networkFailures = 0;
          dispatch(setSession(response.session));
          void fetch('/api/auth/marker', { method: 'POST' }).catch(() => {
            console.debug('[AUTH] Session marker could not be refreshed');
          });

          const companyIds = response.session.user.companyIds ?? [];

          if (companyIds.length === 1) {
            // Caso normal: una sola empresa → seleccionarla directamente.
            dispatch(setSelectedCompany(companyIds[0]));
          } else {
            // Múltiples empresas o ninguna → ir al selector.
            // BusinessSelectorForm se encarga de seleccionar o crear.
            router.push('/login/select-business');
          }
          return;
        }

        networkFailures = 0;
        unauthenticatedChecks += 1;
        if (unauthenticatedChecks < SESSION_CHECK_RETRIES) {
          retry();
          return;
        }

        dispatch(clearSession());
        router.replace('/login');
      } catch {
        networkFailures += 1;
        if (networkFailures < SESSION_NETWORK_RETRIES) {
          retry();
          return;
        }

        console.debug('[AUTH] Session check deferred after network failures');
      }
    }

    syncSession();

    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [dispatch, isAuthenticated, router]);
}
