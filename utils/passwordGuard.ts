import { checkPassword, type PasswordContext } from './passwordPolicy.js';
import { getServerTexts } from '../i18n/index.js';

type Texts = ReturnType<typeof getServerTexts>;

const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Rechaza (400) cualquier valor que no sea un string no vacío: evita objetos/arrays inyectados en el body. */
export function assertString(value: unknown, message: string, maxLength = 1000): asserts value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
    throw { status: 400, message };
  }
}

export function assertEmail(value: unknown, t: Texts): asserts value is string {
  assertString(value, t.AUTH_EMAIL_REQUIRED, MAX_EMAIL_LENGTH);
  if (!EMAIL_PATTERN.test(value)) throw { status: 400, message: t.AUTH_EMAIL_INVALID };
}

/** Autoridad de la política de contraseñas: se aplica al crear cuentas, nunca al iniciar sesión. */
export function assertPasswordPolicy(password: unknown, context: PasswordContext, t: Texts): asserts password is string {
  assertString(password, t.AUTH_PASSWORD_REQUIRED, 10_000);
  const result = checkPassword(password, context);
  if (!result.ok) {
    throw { status: 400, message: t.AUTH_PASSWORD_WEAK(result.failed.map(rule => t.PASSWORD_RULES[rule])) };
  }
}