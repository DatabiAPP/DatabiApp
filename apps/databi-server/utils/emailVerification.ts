import crypto from 'node:crypto';

// Verificación de correo: el usuario recibe un token aleatorio de un solo uso. En la base de datos
// solo se guarda su hash SHA-256, así que una filtración de la colección no permite verificar
// cuentas. El token tiene 256 bits de entropía: no hace falta un hash lento ni comparar a mano.

export const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function hashVerificationToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateVerificationToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, tokenHash: hashVerificationToken(token) };
}

/** Descarta de entrada cualquier cosa que no tenga la forma exacta de un token (objetos, arrays, texto largo). */
export function isWellFormedToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}

// El token viaja en el fragmento (#token=...): el navegador nunca lo envía al servidor, así que no
// queda en logs de acceso ni en cabeceras Referer. La base sale de FRONTEND_BASE_URL, jamás de la
// petición, para que nadie pueda fabricar enlaces que apunten a otro dominio.
export function buildVerificationUrl(token: string, baseUrl = process.env.FRONTEND_BASE_URL): string {
  return buildFrontendTokenUrl('/auth/verify-email', token, baseUrl);
}

export function buildInvitationUrl(token: string, baseUrl = process.env.FRONTEND_BASE_URL): string {
  return buildFrontendTokenUrl('/auth/accept-invitation', token, baseUrl);
}

export function buildFrontendTokenUrl(
  path: string,
  token: string,
  baseUrl = process.env.FRONTEND_BASE_URL
): string {
  const isProduction = process.env.NODE_ENV === 'production';
  const raw = baseUrl?.trim() || (isProduction ? '' : 'http://localhost:3000');
  if (!raw) throw new Error('FRONTEND_BASE_URL no está configurada');

  const parsed = new URL(raw);
  if (isProduction && parsed.protocol !== 'https:') {
    throw new Error('FRONTEND_BASE_URL debe usar https en producción');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('FRONTEND_BASE_URL no es una URL http(s) válida');
  }
  return `${parsed.origin}${path}#token=${encodeURIComponent(token)}`;
}