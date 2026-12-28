'use client';

import { Provider } from 'react-redux';
import { store } from '../store/store';
import React, { useEffect } from 'react';
import { useInitialSessionSync } from '@/hooks/useInitialSessionSync';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initAuthzBroadcastListener } from '@/api/authzObserver';
import { initReportDataBroadcastListener } from '@/api/reportDataObserver';

/**
 * Componente que sincroniza la sesión inicial.
 * Se ejecuta una sola vez cuando la app carga.
 */
function SessionInitializer({ children }: { children: React.ReactNode }) {
  useInitialSessionSync();
  useEffect(() => {
    const stopAuthz = initAuthzBroadcastListener();
    const stopReportData = initReportDataBroadcastListener();
    return () => {
      stopAuthz();
      stopReportData();
    };
  }, []);
  return <>{children}</>;
}

export default function ReduxProvider({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <TooltipProvider delayDuration={250} skipDelayDuration={150}>
        <SessionInitializer>{children}</SessionInitializer>
      </TooltipProvider>
    </Provider>
  );
}
