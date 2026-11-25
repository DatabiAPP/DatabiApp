'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { apiFetch } from '@/api/apiClient';
import { AUTH_GOOGLE_CALLBACK_PATH } from '@/config/api';
import { LoadingState } from '@/components/ui/loading-state';
import { getLocaleTexts } from '@/i18n';
import type { LoginResponse } from '@ikxvxn/databi-sharedtypes';

const loadingText = getLocaleTexts().pages.login.googleConnecting;

/**
 * Componente que maneja la lógica de callback de Google
 * Separado porque usa useSearchParams() que requiere Suspense Boundary
 */
function GoogleCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = searchParams.get('code');
    const state = searchParams.get('state');

    if (!code) {
      setError('No se recibió código de autorización de Google.');
      return;
    }

    const params = new URLSearchParams();
    params.set('code', code);
    if (state) params.set('state', state);

    apiFetch<LoginResponse>(`${AUTH_GOOGLE_CALLBACK_PATH}?${params.toString()}`, {
      credentials: 'include',
    })
      .then(async () => {
        // Setear cookie marker en el dominio del frontend para el middleware
        await fetch('/api/auth/marker', { method: 'POST' });
        router.replace('/inicio');
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Error al autenticar con Google.');
      });
  }, [router, searchParams]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#071528]">
        <div className="rounded-xl border border-white/10 bg-[#0b1628]/85 p-8 text-center max-w-sm">
          <p className="text-red-400 text-sm mb-4">{error}</p>
          <button
            className="text-[var(--primary)] text-sm hover:underline"
            onClick={() => router.replace('/login')}
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#071528]">
      <LoadingState label={loadingText} className="text-white/70" />
    </div>
  );
}

/**
 * Página de callback OAuth de Google.
 * Google redirige aquí con ?code=...&state=...
 * Esta página reenvía el code al servidor Express,
 * que valida, crea la cookie de sesión y responde.
 */
export default function GoogleCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#071528]">
          <LoadingState label={loadingText} className="text-white/70" />
        </div>
      }
    >
      <GoogleCallbackContent />
    </Suspense>
  );
}
