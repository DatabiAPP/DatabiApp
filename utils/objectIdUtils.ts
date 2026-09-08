import { Types } from 'mongoose';
import { assertOrThrow } from './errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

/**
 * INC-02: helper único de conversión a ObjectId, con validación, para
 * reemplazar las copias locales de `oid()` en companyService/externalDbService
 * (una de ellas no validaba y dejaba propagar el BSONError como 500 crudo).
 * Rechaza formatos inválidos con 400 antes de construir el ObjectId.
 */
export function oid(id: string, message?: string): Types.ObjectId {
  assertOrThrow(Types.ObjectId.isValid(id), 400, message ?? getServerTexts().ERR_INVALID_OBJECT_ID);
  return new Types.ObjectId(id);
}
