import { NextRequest, NextResponse } from 'next/server';

/**
 * Middleware de protección de rutas.
 *
 * - Las rutas públicas (/login, /auth/...) se dejan pasar siempre.
 * - El resto requieren la cookie de sesión.
 *   Si no existe se redirige a /login.
 *
 * La validación real de la sesión la hace el servidor Express;
 * aquí solo verificamos que la cookie existe para evitar flashes
 * de contenido privado en el cliente.
 */

const PUBLIC_EXACT = ['/login'];
const PUBLIC_PREFIXES = ['/auth', '/api', '/backend'];
// Debe ser distinto de la cookie HttpOnly del backend. En localhost las
// cookies comparten host aunque frontend y backend usen puertos distintos.
const SESSION_MARKER_COOKIE_NAME =
  process.env.SESSION_MARKER_COOKIE_NAME ?? 'databi_session_marker';

function isPublic(pathname: string): boolean {
  if (PUBLIC_EXACT.includes(pathname)) return true;
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isPublic(pathname)) {
    if (pathname === '/login') {
      const hasSensitiveQuery =
        req.nextUrl.searchParams.has('email') || req.nextUrl.searchParams.has('password');
      if (hasSensitiveQuery) {
        const cleanUrl = req.nextUrl.clone();
        cleanUrl.searchParams.delete('email');
        cleanUrl.searchParams.delete('password');
        return NextResponse.redirect(cleanUrl);
      }
    }
    return NextResponse.next();
  }

  const sessionCookie = req.cookies.get(SESSION_MARKER_COOKIE_NAME);
  if (!sessionCookie) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  /*
   * Aplica el middleware a todas las rutas EXCEPTO:
   * - archivos estáticos (_next/static, _next/image, favicon, etc.)
   * - archivos de la carpeta public (svg, png, ico…)
   */
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'],
};
