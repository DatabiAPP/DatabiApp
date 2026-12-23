import { assertOrThrow } from '../errorHandlerUtils.js';
import type { IParamValidator, ValidatorOptions } from './IParamValidator.js';
import type { ServerTexts } from '../../i18n/index.js';

export class NumericContinuousValidator implements IParamValidator {
  validateDefaultValue(value: unknown, _opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(
      typeof value === 'number' && !isNaN(value),
      400,
      t.ERR_INVALID_DEFAULT_VALUE_NUMERIC_CONTINUOUS
    );
  }

  isValidExcelCellValue(value: unknown, _opts: ValidatorOptions): boolean {
    const num = typeof value === 'number' ? value : Number(value);
    return !isNaN(num);
  }
}

export class NumericDiscreteValidator implements IParamValidator {
  validateDefaultValue(value: unknown, opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(
      typeof value === 'number' && Number.isInteger(value),
      400,
      t.ERR_INVALID_DEFAULT_VALUE_NUMERIC_DISCRETE
    );
    assertOrThrow(
      (value as number) >= 0 && (value as number) <= (opts.discreteCount ?? 0),
      400,
      t.ERR_INVALID_DEFAULT_VALUE_DISCRETE_RANGE
    );
  }

  isValidExcelCellValue(value: unknown, opts: ValidatorOptions): boolean {
    const num = typeof value === 'number' ? value : Number(value);
    if (isNaN(num) || !Number.isInteger(num)) return false;
    return num >= 0 && num <= (opts.discreteCount ?? 0);
  }
}

export class CategoryValidator implements IParamValidator {
  validateDefaultValue(value: unknown, opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(typeof value === 'string', 400, t.ERR_INVALID_DEFAULT_VALUE_CATEGORY_TYPE);
    assertOrThrow(
      !!opts.categories && opts.categories.includes(value as string),
      400,
      t.ERR_INVALID_DEFAULT_VALUE_CATEGORY_NOT_FOUND
    );
  }

  isValidExcelCellValue(value: unknown, opts: ValidatorOptions): boolean {
    const str = typeof value === 'string' ? value : String(value);
    return opts.categories ? opts.categories.includes(str.trim()) : false;
  }
}

/**
 * Geolocalización: almacenada como { provinceId, cantonId, districtId }.
 * En el Excel, la columna contiene el código "{idProvincia}-{idCanton}-{idDistrito}".
 */
export class GeolocationValidator implements IParamValidator {
  validateDefaultValue(value: unknown, _opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(
      typeof value === 'object' && value !== null,
      400,
      t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_TYPE
    );
    const geo = value as Record<string, unknown>;
    assertOrThrow(
      typeof geo.provinceId === 'number' &&
        !isNaN(geo.provinceId) &&
        typeof geo.cantonId === 'number' &&
        !isNaN(geo.cantonId) &&
        typeof geo.districtId === 'number' &&
        !isNaN(geo.districtId),
      400,
      t.ERR_INVALID_DEFAULT_VALUE_GEOLOCATION_COORDS
    );
  }

  /** Valida que la celda de Excel contenga un código de distrito numérico válido. */
  //HP; En vez de validarlo numericamente, podría consultarse si el código de cantón existe (la estructura de datos que contiene todos los valores podria ser de utrilidad para no llamar a la base de datos)
  isValidExcelCellValue(value: unknown, _opts: ValidatorOptions): boolean {
    const str = (typeof value === 'string' ? value : String(value ?? '')).trim();
    if (!str || !/^\d+$/.test(str)) return false;
    return parseInt(str, 10) > 0;
  }
}

export class TextValidator implements IParamValidator {
  validateDefaultValue(value: unknown, _opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(typeof value === 'string', 400, t.ERR_INVALID_DEFAULT_VALUE_TEXT_TYPE);
  }

  isValidExcelCellValue(value: unknown, _opts: ValidatorOptions): boolean {
    return typeof value === 'string' || value !== null;
  }
}

export class DateValidator implements IParamValidator {
  validateDefaultValue(value: unknown, _opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(
      (value instanceof Date && !Number.isNaN(value.getTime())) ||
        (typeof value === 'string' && !Number.isNaN(Date.parse(value))),
      400,
      t.ERR_INVALID_DEFAULT_VALUE_DATE_TYPE
    );
  }

  isValidExcelCellValue(value: unknown, _opts: ValidatorOptions): boolean {
    return (
      (value instanceof Date && !Number.isNaN(value.getTime())) ||
      (typeof value === 'string' && !Number.isNaN(Date.parse(value)))
    );
  }
}

export class BooleanValidator implements IParamValidator {
  validateDefaultValue(value: unknown, _opts: ValidatorOptions, t: ServerTexts): void {
    assertOrThrow(typeof value === 'boolean', 400, t.ERR_INVALID_DEFAULT_VALUE_BOOLEAN_TYPE);
  }

  isValidExcelCellValue(value: unknown, _opts: ValidatorOptions): boolean {
    return typeof value === 'boolean' || value === 'true' || value === 'false';
  }
}
