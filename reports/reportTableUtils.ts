import type { IExternalDb, ITable } from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';

/** Obtiene una tabla configurada o devuelve el error localizado del servicio de origen. */
export function getTableOrThrow(db: IExternalDb, tableName: string, lang?: string): ITable {
  const table = db.tables?.find(candidate => candidate.name === tableName);
  assertOrThrow(table, 404, getServerTexts(lang).ERR_TABLE_NOT_FOUND(tableName));
  return table;
}
