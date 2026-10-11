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
// Páginas públicas que se usan sin sesión: no deben mandar al usuario a /login.
const PAGES_WITHOUT_SESSION = ['/auth/verify-email', '/auth/reset-password'];

export function useInitialSessionSync() {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  useEffect(() => {
    if (isAuthenticated) return;
    let cancelled = false;
    let retryTimer: number | undefined;

    const retry = () => {
      if (!cancelled) {
        retryTimer = window.setTimeout(syncSession, 1500);
      }
    };

    async function syncSession() {
      try {
        const response = await getSession();
        if (response?.session) {
          dispatch(setSession(response.session));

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

        dispatch(clearSession());
        if (!PAGES_WITHOUT_SESSION.includes(window.location.pathname)) router.replace('/login');
      } catch {
        retry();
        console.debug('[AUTH] No active session found');
      }
    }

    syncSession();

    return () => {
      cancelled = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
    };
  }, [dispatch, isAuthenticated, router]);
}
