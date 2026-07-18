import type { VirtualParameterType } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from './errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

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
  if (defaultValue === undefined || defaultValue === null) {
    return;
  }

  switch (parameterType) {
    case 'numeric_continuous': {
      assertOrThrow(
        typeof defaultValue === 'number' && !isNaN(defaultValue),
        400,
        t.ERR_INVALID_DEFAULT_VALUE_NUMERIC_CONTINUOUS
      );
      break;
    }

    case 'numeric_discrete': {
      assertOrThrow(
        typeof defaultValue === 'number' && Number.isInteger(defaultValue),
        400,
        t.ERR_INVALID_DEFAULT_VALUE_NUMERIC_DISCRETE
      );
      assertOrThrow(
        (defaultValue as number) >= 0 && (defaultValue as number) <= (discreteCount ?? 0),
        400,
        t.ERR_INVALID_DEFAULT_VALUE_DISCRETE_RANGE
      );
      break;
    }

    case 'category': {
      assertOrThrow(
        typeof defaultValue === 'string',
        400,
        t.ERR_INVALID_DEFAULT_VALUE_CATEGORY_TYPE
      );
      assertOrThrow(
        !!categories && categories.includes(defaultValue as string),
        400,
        t.ERR_INVALID_DEFAULT_VALUE_CATEGORY_NOT_FOUND
      );
      break;
    }

    case 'geolocation': {
      assertOrThrow(
        typeof defaultValue === 'object' && defaultValue !== null,
        400,
        t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_TYPE
      );
      const geo = defaultValue as Record<string, unknown>;
      assertOrThrow(
        typeof geo.latitude === 'number' &&
          !isNaN(geo.latitude) &&
          typeof geo.longitude === 'number' &&
          !isNaN(geo.longitude),
        400,
        t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_COORDS
      );
      assertOrThrow(
        (geo.latitude as number) >= -90 &&
          (geo.latitude as number) <= 90 &&
          (geo.longitude as number) >= -180 &&
          (geo.longitude as number) <= 180,
        400,
        t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_RANGE
      );
      break;
    }

    case 'text': {
      assertOrThrow(
        typeof defaultValue === 'string',
        400,
        t.ERR_INVALID_DEFAULT_VALUE_TEXT_TYPE
      );
      break;
    }

    default: {
      assertOrThrow(false, 400, t.ERR_UNKNOWN_PARAMETER_TYPE);
    }
  }
}

/**
 * Valida el valor de una celda de Excel según el tipo de parámetro.
 * Retorna true si es válido (los valores vacíos se consideran válidos y se ignoran).
 */
export function isValidExcelCellValue(
  cellValue: unknown,
  parameterType: VirtualParameterType,
  categories?: string[],
  discreteCount?: number
): boolean {
  if (cellValue === undefined || cellValue === null || cellValue === '') {
    return true;
  }

  if (typeof cellValue === 'object') {
    cellValue = String(cellValue).trim();
    if (cellValue === '') {
      return true;
    }
  }

  switch (parameterType) {
    case 'numeric_continuous': {
      const num = typeof cellValue === 'number' ? cellValue : Number(cellValue);
      return !isNaN(num);
    }

    case 'numeric_discrete': {
      const num = typeof cellValue === 'number' ? cellValue : Number(cellValue);
      if (isNaN(num) || !Number.isInteger(num)) {
        return false;
      }
      return num >= 0 && num <= (discreteCount ?? 0);
    }

    case 'category': {
      const str = typeof cellValue === 'string' ? cellValue : String(cellValue);
      return categories ? categories.includes(str.trim()) : false;
    }

    case 'geolocation': {
      const str = typeof cellValue === 'string' ? cellValue : String(cellValue);
      return str.trim().length > 0;
    }

    case 'text': {
      return typeof cellValue === 'string' || cellValue !== null;
    }

    default: {
      return false;
    }
  }
}
