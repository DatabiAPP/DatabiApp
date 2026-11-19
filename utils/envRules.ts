// Reglas de validación del entorno (puras, sin efectos). El arranque las ejecuta en validateEnv.ts.

const REQUIRED = ['MONGO_URI', 'ENCRYPTION_KEY', 'ENCRYPTION_IV', 'SESSION_SECRET'] as const;

// Sin estas, partes de la API no funcionan, pero el resto sí: solo se advierte.
export const RECOMMENDED_IN_PRODUCTION = [
  'TENANT_CLUSTER_URI',
  'GEO_MONGO_URI',
  'FRONTEND_BASE_URL',
  'CRON_SECRET',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'BLOB_READ_WRITE_TOKEN',
] as const;

const REQUIRED_IN_PRODUCTION = ['RESEND_API_KEY', 'EMAIL_FROM'] as const;

const HEX = /^[0-9a-fA-F]+$/;

export function validateEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  const errors: string[] = [];

  for (const name of REQUIRED) {
    if (!env[name]?.trim()) errors.push(`${name} no está definida`);
  }

  if (env.NODE_ENV === 'production') {
    for (const name of REQUIRED_IN_PRODUCTION) {
      if (!env[name]?.trim()) errors.push(`${name} es obligatoria en producción`);
    }
  }

  // AES-256-CBC: clave de 32 bytes (64 hex) e IV de 16 bytes (32 hex).
  // Buffer.from(..., 'hex') trunca en silencio ante caracteres inválidos.
  const key = env.ENCRYPTION_KEY?.trim();
  if (key && !(key.length === 64 && HEX.test(key))) {
    errors.push('ENCRYPTION_KEY debe ser una cadena hexadecimal de 64 caracteres (32 bytes)');
  }
  // Firma HMAC de la cookie de sesión: una clave corta o predecible permite falsificar sesiones.
  const sessionSecret = env.SESSION_SECRET?.trim();
  if (sessionSecret && sessionSecret.length < 32) {
    errors.push('SESSION_SECRET debe tener al menos 32 caracteres');
  }

  const iv = env.ENCRYPTION_IV?.trim();
  if (iv && !(iv.length === 32 && HEX.test(iv))) {
    errors.push('ENCRYPTION_IV debe ser una cadena hexadecimal de 32 caracteres (16 bytes)');
  }

  return errors;
}
