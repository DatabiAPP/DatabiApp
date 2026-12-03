'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAppDispatch, useAppSelector } from './useStore';
import {
  clearSession,
  restoreSession,
  selectIsAuthenticated,
} from '@/store/authSlice';
import { getSession } from '@/api/authService';
import { clearStoredCurrentCompanyId, getStoredCurrentCompanyId, saveCurrentCompanyId } from '@/lib/utils';

/**
 * Hook para sincronizar la sesión cuando carga la app.
 * Verifica GET /auth/session (usa la cookie HttpOnly de sesión).
 * Si hay sesión válida, actualiza el estado Redux y selecciona la empresa activa.
 *
 * La empresa activa se restaura desde localStorage cuando sigue asignada al usuario;
 * si no, se usa la primera disponible. La selección y creación ocurren en la app.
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
const PAGES_WITHOUT_SESSION = [
  '/auth/verify-email',
  '/auth/reset-password',
  '/auth/accept-invitation',
];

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
        if (cancelled) return;
        if (response?.session) {
          const companyIds = response.session.user.companyIds ?? [];
          const storedCompanyId = getStoredCurrentCompanyId();
          const activeCompanyId =
            storedCompanyId && companyIds.includes(storedCompanyId)
              ? storedCompanyId
              : companyIds[0] ?? null;

          if (activeCompanyId) {
            saveCurrentCompanyId(activeCompanyId);
          } else {
            clearStoredCurrentCompanyId();
          }
          dispatch(restoreSession({ session: response.session, selectedCompanyId: activeCompanyId }));
          return;
        }

        dispatch(clearSession());
        if (!PAGES_WITHOUT_SESSION.includes(window.location.pathname)) router.replace('/login');
      } catch {
        if (cancelled) return;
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
