import type { ServerTexts } from '../../i18n/index.js';

export interface ValidatorOptions {
  categories?: string[];
  discreteCount?: number;
}

/**
 * Contrato que debe cumplir cada validador por tipo de parámetro.
 * `t` se recibe como parámetro para evitar cachear textos de un idioma anterior.
 */
export interface IParamValidator {
  /**
   * Valida que `value` cumpla las restricciones del tipo.
   * Lanza un error HTTP 400 si es inválido.
   * `undefined` / `null` siempre son válidos (el caller los filtra antes).
   */
  validateDefaultValue(value: unknown, options: ValidatorOptions, t: ServerTexts): void;

  /**
   * Indica si un valor de celda Excel es aceptable para importación.
   * Los valores vacíos se manejan en el caller; aquí se asume que el valor no está vacío.
   */
  isValidExcelCellValue(value: unknown, options: ValidatorOptions): boolean;
}
