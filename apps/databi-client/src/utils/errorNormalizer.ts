/**
 * Utility para normalizar y clasificar errores de red/API
 * Reutilizable en toda la aplicación
 */

export type ErrorType =
  | 'server_unavailable'
  | 'network'
  | 'auth'
  | 'validation'
  | 'rate_limit'
  | 'payload_too_large'
  | 'generic';

interface NormalizedError {
  type: ErrorType;
  message: string;
  isNetworkError: boolean;
}

/**
 * Patrones que indican que el servidor no está disponible
 */
const NETWORK_ERROR_PATTERNS = [
  'Failed to fetch',
  'Network request failed',
  'ECONNREFUSED',
  'ECONNRESET',
  'ERR_',
  'getaddrinfo',
  'ETIMEDOUT',
  'EHOSTUNREACH',
];

/**
 * Patrones que indican errores de autenticación
 */
const AUTH_ERROR_PATTERNS = ['Unauthorized', '401', 'Invalid credentials', 'Token expired'];

/**
 * Patrones que indican rate limit
 */
const RATE_LIMIT_PATTERNS = ['429', 'too many', 'rate limit', 'demasiados intentos'];

/**
 * Patrones que indican que el payload enviado excede el límite del servidor
 */
const PAYLOAD_TOO_LARGE_PATTERNS = [
  '413',
  'payload too large',
  'request entity too large',
  'entity too large',
];

/**
 * Patrones que indican errores de validación
 */
const VALIDATION_ERROR_PATTERNS = ['validation', 'invalid', 'required', 'format'];

/**
 * Normaliza un error desconocido a una estructura consistente
 *
 * @param error Error desconocido (puede ser Error, string, etc)
 * @returns Objeto normalizado con tipo, mensaje e indicador de error de red
 */
export function normalizeError(error: unknown): NormalizedError {
  const message = extractErrorMessage(error);
  const isNetworkError = isNetworkErrorMessage(message);
  const type = classifyError(message);

  return {
    type,
    message,
    isNetworkError,
  };
}

/**
 * Extrae el mensaje de error desde cualquier tipo de error
 */
function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string') {
    return error;
  }

  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as Record<string, unknown>).message);
  }

  return 'Unknown error occurred';
}

/**
 * Verifica si el mensaje corresponde a un error de red/conexión
 */
function isNetworkErrorMessage(message: string): boolean {
  return NETWORK_ERROR_PATTERNS.some((pattern) =>
    message.toLowerCase().includes(pattern.toLowerCase())
  );
}

/**
 * Clasifica el tipo de error basándose en el mensaje
 */
function classifyError(message: string): ErrorType {
  const lowerMessage = message.toLowerCase();

  if (isNetworkErrorMessage(message)) {
    return 'server_unavailable';
  }

  if (PAYLOAD_TOO_LARGE_PATTERNS.some((p) => lowerMessage.includes(p.toLowerCase()))) {
    return 'payload_too_large';
  }

  if (RATE_LIMIT_PATTERNS.some((p) => lowerMessage.includes(p.toLowerCase()))) {
    return 'rate_limit';
  }

  if (AUTH_ERROR_PATTERNS.some((p) => lowerMessage.includes(p.toLowerCase()))) {
    return 'auth';
  }

  if (VALIDATION_ERROR_PATTERNS.some((p) => lowerMessage.includes(p.toLowerCase()))) {
    return 'validation';
  }

  return 'generic';
}
