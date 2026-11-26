import { checkPassword, type PasswordContext } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import { AppError } from './appError.js';

type Texts = ReturnType<typeof getServerTexts>;

/** Rechaza (400) cualquier valor que no sea un string no vacío: evita objetos/arrays inyectados en el body. */
export function assertString(value: unknown, message: string, maxLength = 1000): asserts value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > maxLength) {
    throw new AppError(message, 400);
  }
}

/** Autoridad de la política de contraseñas: se aplica al crear cuentas, nunca al iniciar sesión. */
export function assertPasswordPolicy(password: unknown, context: PasswordContext, t: Texts): asserts password is string {
  assertString(password, t.AUTH_PASSWORD_REQUIRED, 10_000);
  const result = checkPassword(password, context);
  if (!result.ok) {
    throw new AppError(
      t.AUTH_PASSWORD_WEAK(result.failed.map(rule => t.PASSWORD_RULES[rule])),
      400
    );
  }
}