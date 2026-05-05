import { z } from 'zod';
import { getLocaleTexts } from '@/i18n';

export interface RegisterStep2Values {
  name: string;
  phone: string;
  province: string;
  canton: string;
  district: string;
  idNumber: string;
  email: string;
  economicActivity: string;
}

const emailSchema = z.string().email();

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
