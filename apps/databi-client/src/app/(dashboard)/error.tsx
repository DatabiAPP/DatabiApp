'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

// RUN-06: boundary específico del dashboard — un error en un módulo (tabla,
// modal, gráfico) no debe tirar abajo toda la navegación/sidebar.
export default function DashboardErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[DashboardErrorBoundary]', error);
  }, [error]);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold">No se pudo cargar esta sección</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        Ocurrió un error al mostrar este contenido. Puedes intentar de nuevo.
      </p>
      <Button onClick={() => reset()}>Reintentar</Button>
    </div>
  );
}
