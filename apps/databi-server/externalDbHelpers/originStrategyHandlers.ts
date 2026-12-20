import type { IExternalDb, ITable, IQueryResult, TypeOfOrigin, ITableImportDefinition } from '@ikxvxn/databi-sharedtypes';
import type { ReportProvider } from '../reports/reportTypes.js';
import quickBooksDesktopHandler from './quickBooksDesktopHandler.js';

// Todos los handlers deben exponer esta interfaz. La implementación puede
// devolver una sola página (QueryResult) cuando se le pasa pageToken, o bien
// devolver todos los registros (Record<string, unknown>[]) si no se pasa token.
export interface OriginHandler {
  syncTable(
    db: IExternalDb,
    table: ITable,
    pageToken?: string | undefined,
    signal?: AbortSignal
  ): Promise<IQueryResult>;
  pingDbByUrl(url: string, token?: string): Promise<boolean>;
  reports?: ReportProvider;
  imports?: readonly TableImport[];
}

export interface TableImport extends ITableImportDefinition {
  source: ITable;
  normalize(record: Record<string, unknown>): Record<string, unknown>;
  inapplicableFields?: readonly string[];
  discriminatorField?: string;
}

//este map sigue el patrón Strategy, lo que permite agregar nuevos orígenes fácilmente a futuro
//funciona escondiendo la complejidad de cada origen en su propio handler y solo exponiendo una interfaz común
//esto permite que el código que usa los handlers no necesite cambiar al agregar nuevos orígenes
const originHandlers: Record<TypeOfOrigin, OriginHandler> = {
  quickbooks_desktop: quickBooksDesktopHandler,
};

export function getOriginHandler(typeOfOrigin: TypeOfOrigin) {
  const handler = originHandlers[typeOfOrigin];
  if (!handler) {
    throw new Error(`no existe método para manejo de origen: ${typeOfOrigin}`);
  }
  return handler;
}

export function getOriginHandlerEntries() {
  return Object.entries(originHandlers) as Array<[TypeOfOrigin, OriginHandler]>;
}

export function getOriginReportProvider(typeOfOrigin: string) {
  return getReportProviderFromHandler(originHandlers[typeOfOrigin as TypeOfOrigin]);
}

export function getReportProviderFromHandler(handler: Pick<OriginHandler, 'reports'> | undefined) {
  return handler?.reports;
}
