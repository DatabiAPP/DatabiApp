import type { VirtualParameterType } from '@ikxvxn/databi-sharedtypes';
import type { IParamValidator } from './IParamValidator.js';
import { assertOrThrow } from '../errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import {
  NumericContinuousValidator,
  NumericDiscreteValidator,
  CategoryValidator,
  GeolocationValidator,
  TextValidator,
} from './validators.js';

const registry = new Map<VirtualParameterType, IParamValidator>([
  ['numeric_continuous', new NumericContinuousValidator()],
  ['numeric_discrete', new NumericDiscreteValidator()],
  ['category', new CategoryValidator()],
  ['geolocation', new GeolocationValidator()],
  ['text', new TextValidator()],
]);

/**
 * Retorna el validador correspondiente al tipo de parámetro.
 * Lanza si el tipo no está registrado.
 */
export function getParamValidator(
  parameterType: VirtualParameterType,
  lang?: string
): IParamValidator {
  const validator = registry.get(parameterType);
  const t = getServerTexts(lang);
  //HP: noo habioa una version donde solo se enviaba el nombre del codigo de error y este resolvia automaticamente? si sí, usa esa. 
  assertOrThrow(validator, 400, t.ERR_UNKNOWN_PARAMETER_TYPE);
  return validator;
}
