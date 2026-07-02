'use client';

import { useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import { selectIsAuthenticated, setSession } from '@/store/authSlice';
import { getSession } from '@/api/authService';

/**
 * Hook para sincronizar la sesión cuando carga la app.
 * Verifica GET /auth/session (usa la cookie HttpOnly de sesión).
 * Si hay sesión válida, actualiza el estado Redux.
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
  const isAuthenticated = useAppSelector(selectIsAuthenticated);
  const hasChecked = useRef(false);

  useEffect(() => {
    // Evitar verificar múltiples veces
    if (hasChecked.current || isAuthenticated) return;
    hasChecked.current = true;

    async function syncSession() {
      try {
        const response = await getSession();
        if (response?.session) {
          dispatch(setSession(response.session));
        }
      } catch (err) {
        // Silent fail - si la sesión no es válida, el usuario se queda en /login
        console.debug('[AUTH] No active session found');
      }
    }

    syncSession();
  }, [dispatch, isAuthenticated]);
}
