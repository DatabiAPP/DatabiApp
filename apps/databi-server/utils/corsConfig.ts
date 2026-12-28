import { getServerTexts } from '../i18n/index.js';

// Dominio oficial del Client. Es público (no es un secreto) y es el único origen remoto
// permitido además de los que se configuren por entorno.
export const OFFICIAL_ORIGIN = 'https://databi-app-client.vercel.app';

const DEV_ORIGIN = 'http://localhost:3000';
const LOCALHOST_ORIGIN = /^http:\/\/localhost:\d+$/;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

type Env = Record<string, string | undefined>;

// Normaliza a "scheme://host[:port]". Descarta cualquier cosa que no sea un origen http(s)
// válido, así un "*" o un valor malformado en la configuración nunca llega a la lista.
export function normalizeOrigin(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

// En producción solo se aceptan orígenes https; localhost solo existe fuera de producción.
export function buildAllowedOrigins(env: Env = process.env): string[] {
  const isProduction = env.NODE_ENV === 'production';
  const configured = [env.FRONTEND_BASE_URL, ...(env.CORS_ALLOWED_ORIGINS?.split(',') ?? [])]
    .map(normalizeOrigin)
    .filter((origin): origin is string => origin !== null)
    .filter(origin => !isProduction || origin.startsWith('https://'));

  return [...new Set([OFFICIAL_ORIGIN, ...configured, ...(isProduction ? [] : [DEV_ORIGIN])])];
}

export function isOriginAllowed(
  origin: string,
  allowedOrigins: readonly string[],
  env: Env = process.env
): boolean {
  if (allowedOrigins.includes(origin)) return true;
  return env.NODE_ENV !== 'production' && LOCALHOST_ORIGIN.test(origin);
}

export function createCorsOptions(env: Env = process.env) {
  const allowedOrigins = buildAllowedOrigins(env);
  return {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Sin cabecera Origin la petición no viene de otro sitio web (same-origin, curl,
      // llamadas servidor a servidor): CORS no aplica. Quién puede llamar lo decide la
      // autenticación, no CORS.
      if (!origin || isOriginAllowed(origin, allowedOrigins, env)) {
        return callback(null, true);
      }
      callback(
        Object.assign(new Error(getServerTexts().ERR_ORIGIN_NOT_ALLOWED), { status: 403 })
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Company-Id'],
    exposedHeaders: ['X-Databi-Authz-Rev', 'X-Databi-Report-Rev'],
    // El navegador cachea el preflight 10 min en vez de repetirlo en cada petición.
    maxAge: 600,
    optionsSuccessStatus: 200,
  };
}

export interface CsrfRequestInfo {
  method: string;
  origin?: string | undefined;
  referer?: string | undefined;
  secFetchSite?: string | undefined;
}

// Segunda barrera contra CSRF, independiente de la configuración de CORS: un método que
// cambia estado debe venir de un origen permitido. Los navegadores siempre mandan Origin en
// POST/PUT/PATCH/DELETE entre sitios; si falta se cae a Referer y luego a Sec-Fetch-Site.
export function evaluateCsrf(
  request: CsrfRequestInfo,
  allowedOrigins: readonly string[],
  env: Env = process.env
): 'allow' | 'block' {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return 'allow';

  if (request.origin) {
    return isOriginAllowed(request.origin, allowedOrigins, env) ? 'allow' : 'block';
  }
  if (request.referer) {
    const refererOrigin = normalizeOrigin(request.referer);
    return refererOrigin && isOriginAllowed(refererOrigin, allowedOrigins, env) ? 'allow' : 'block';
  }
  if (request.secFetchSite === 'cross-site') return 'block';

  // Sin ninguna señal de navegador (curl, scripts, servidor a servidor) no hay un usuario
  // cuya sesión se pueda secuestrar mediante CSRF.
  return 'allow';
}
