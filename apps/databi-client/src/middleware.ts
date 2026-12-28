import { NextRequest, NextResponse } from 'next/server';

/**
 * Middleware de protección de rutas y de Content-Security-Policy.
 *
 * - Las rutas públicas (/login, /auth/...) se dejan pasar siempre.
 * - El resto requieren la cookie de sesión.
 *   Si no existe se redirige a /login.
 * - Toda respuesta que pasa recibe un CSP con un nonce nuevo por petición.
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

// Todo el tráfico al backend pasa por el rewrite same-origin /backend, no hay
// fuentes ni scripts de terceros: por eso 'self' basta. Si se agrega un origen
// externo, documentarlo en docs/SECURITY_HEADERS.md.
function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    // 'strict-dynamic' deja cargar los chunks que cargan los scripts con nonce.
    // 'unsafe-eval' solo en dev: React/Next lo necesitan para el overlay de errores y HMR.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Los componentes (Radix, gráficos) emiten estilos inline; los scripts sí van estrictos.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${isDev ? ' ws: wss:' : ''}`,
    // La vista previa de un PDF de reporte se muestra en un <iframe> con una URL blob: creada por la
    // propia app; ningún otro origen puede embeberse.
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

function nextWithCsp(req: NextRequest): NextResponse {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);

  // Next lee el nonce de la cabecera CSP de la *request* y lo aplica a sus scripts.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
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
    return nextWithCsp(req);
  }

  const sessionCookie = req.cookies.get(SESSION_MARKER_COOKIE_NAME);
  if (!sessionCookie) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    return NextResponse.redirect(loginUrl);
  }

  return nextWithCsp(req);
}

export const config = {
  /*
   * Aplica el middleware a todas las rutas EXCEPTO:
   * - archivos estáticos (_next/static, _next/image, favicon, etc.)
   * - archivos de la carpeta public (svg, png, ico…)
   * - la ruta de comprobación de Azure Static Web Apps
   */
  matcher: ['/((?!\\.swa/health\\.html$|_next/static|_next/image|favicon.ico|backend(?:/|$)|api(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)'],
};
