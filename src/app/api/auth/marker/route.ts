import { NextResponse } from 'next/server';

/**
 * API route que actúa como "marker" de sesión para el middleware de Next.js.
 *
 * PROBLEMA:
 * El backend (databi-server-omega.vercel.app) setea la cookie de sesión en su
 * propio dominio. El middleware de Next.js corre en el dominio del frontend
 * (databi-client-gamma.vercel.app) y nunca puede ver esa cookie.
 *
 * SOLUCIÓN:
 * Después de un login exitoso, el cliente llama a POST /api/auth/marker y este
 * route setea la misma cookie en el dominio del frontend. El middleware puede
 * leerla y permitir el acceso a rutas protegidas.
 *
 * SEGURIDAD:
 * Esta cookie es solo un indicador de existencia — la validación real de la sesión
 * la hace el backend en cada llamada a la API con su propia cookie HttpOnly.
 */

// No reutilizar SESSION_COOKIE_NAME: en localhost el navegador comparte
// cookies entre puertos y este marker sobrescribiría la sesión del backend.
const SESSION_MARKER_COOKIE_NAME =
  process.env.SESSION_MARKER_COOKIE_NAME ?? 'databi_session_marker';
// 7 días, igual que la sesión del backend
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

export async function POST(request: Request) {
  const response = NextResponse.json({ ok: true });
  const isHttps = new URL(request.url).protocol === 'https:';
  response.cookies.set(SESSION_MARKER_COOKIE_NAME, '1', {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(SESSION_MARKER_COOKIE_NAME);
  return response;
}
