'use client';

import { Provider } from 'react-redux';
import { store } from '../store/store';
import React from 'react';
import { useInitialSessionSync } from '@/hooks/useInitialSessionSync';

/**
 * Componente que sincroniza la sesión inicial.
 * Se ejecuta una sola vez cuando la app carga.
 */
function SessionInitializer({ children }: { children: React.ReactNode }) {
  useInitialSessionSync();
  return <>{children}</>;
}

export default function ReduxProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <SessionInitializer>{children}</SessionInitializer>
    </Provider>
  );
}
