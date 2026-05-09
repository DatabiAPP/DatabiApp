import { z } from 'zod';
import { getLocaleTexts } from '@/i18n';

export interface RegisterStep2Values {
  name: string;
  phone: string;
  province: string;
  canton: string;
  district: string;
  idNumber: string;
  economicActivity: string;
}

export interface RegisterStep3Values {
  email: string;
  password: string;
  confirmPassword: string;
}

const emailSchema = z.string().email();
const passwordSchema = z.string().min(8);

/**
 * Valida si un número de identificación de CR es válido.
 * Debe tener exactamente 8 dígitos.
 * @returns mensaje de error localizado o null si es válido
 */
export function validateIDNumber(value: string): string | null {
  if (!value) return null;
  const idSchema = z.string().regex(/^\d{8}$/);
  const result = idSchema.safeParse(value);
  if (result.success) return null;
  const locale = getLocaleTexts();
  return locale.pages.register.errors.idNumberInvalid;
}

/**
 * Valida si un string es un email válido.
 * @returns mensaje de error localizado o null si es válido
 */
export function validateEmail(value: string): string | null {
  if (!value) return null; // No mostrar error si el campo está vacío
  const result = emailSchema.safeParse(value);
  if (result.success) return null;
  const locale = getLocaleTexts();
  return locale.pages.register.errors.emailInvalid;
}

/**
 * Valida si una contraseña es válida (mínimo 8 caracteres).
 * @returns mensaje de error localizado o null si es válida
 */
export function validatePassword(value: string): string | null {
  if (!value) return null;
  const result = passwordSchema.safeParse(value);
  if (result.success) return null;
  const locale = getLocaleTexts();
  return locale.pages.register.errors.passwordTooShort;
}

/**
 * Valida si las contraseñas coinciden.
 * @returns mensaje de error localizado o null si coinciden
 */
export function validatePasswordMatch(password: string, confirmPassword: string): string | null {
  if (!confirmPassword) return null;
  if (password !== confirmPassword) {
    const locale = getLocaleTexts();
    return locale.pages.register.errors.passwordMismatch;
  }
  return null;
}
