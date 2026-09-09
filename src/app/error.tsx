'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

// RUN-06: Error boundary de Next.js (convención app/error.tsx) para toda la
// app fuera de (dashboard) — evita que un error de render deje al usuario con
// una pantalla en blanco sin ninguna salida.
export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[ErrorBoundary]', error);
  }, [error]);

  return (
    <div className="flex h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold">Ocurrió un error inesperado</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        Algo falló al cargar esta página. Puedes intentar de nuevo o volver más tarde.
      </p>
      <div className="flex gap-2">
        <Button onClick={() => reset()}>Reintentar</Button>
        <Button variant="outline" onClick={() => (window.location.href = '/')}>
          Ir al inicio
        </Button>
      </div>
    </div>
  );
}
