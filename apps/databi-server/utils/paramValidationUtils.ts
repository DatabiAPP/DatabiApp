import type { VirtualParameterType } from '@ikxvxn/databi-sharedtypes';
import { hasEmailFormat } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from './errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { getParamValidator } from './paramValidators/ParamValidatorFactory.js';

/**
 * Valida que el defaultValue cumpla con las restricciones del tipo de parámetro.
 * Lanza un error (status 400) si la validación falla.
 */
export function validateDefaultValue(
  defaultValue: unknown,
  parameterType: VirtualParameterType,
  categories?: string[],
  discreteCount?: number,
  lang?: string
): void {
  const t = getServerTexts(lang);

  // defaultValue es opcional: undefined/null son válidos.
  if (defaultValue === undefined || defaultValue === null) return;

  const validator = getParamValidator(parameterType, lang);
  validator.validateDefaultValue(defaultValue, { categories, discreteCount }, t);
}

/**
 * Valida el valor de una celda de Excel según el tipo de parámetro.
 * Retorna true si es válido (los valores vacíos se consideran válidos y se ignoran).
 *
 * NOTA: para el tipo 'geolocation' el caller construye primero el objeto
 * { provinceId, cantonId, districtId } a partir de las 3 columnas y luego
 * pasa ese objeto aquí.
 */
export function isValidExcelCellValue(
  cellValue: unknown,
  parameterType: VirtualParameterType,
  categories?: string[],
  discreteCount?: number
): boolean {
  if (cellValue === undefined || cellValue === null || cellValue === '') return true;

  if (typeof cellValue === 'object' && !(cellValue instanceof Date)) {
    // Para geolocation el objeto construido se pasa directamente al validador.
    //HP: en vez de usar 'geolocation' usa el objeto de geolocalización para validar, no el string del excel'
    if (parameterType !== 'geolocation') {
      const str = String(cellValue).trim();
      if (str === '') return true;
      cellValue = str;
    }
  }

  try {
    const validator = getParamValidator(parameterType);
    return validator.isValidExcelCellValue(cellValue, { categories, discreteCount });
  } catch {
    return false;
  }
}

/** Devuelve el correo sin espacios externos si tiene formato válido; si no, undefined. */
export function normalizeEmailParamValue(value: string): string | undefined {
  const email = value.trim();
  return hasEmailFormat(email) ? email : undefined;
}

export { getParamValidator } from './paramValidators/ParamValidatorFactory.js';
export { assertOrThrow };
