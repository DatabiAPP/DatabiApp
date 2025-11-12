import type { IExternalDB, ITable } from '../interfaces/externalDbInterfaces.ts';
import type { IQueryResult } from '../interfaces/queryResult.ts';
import quickBooksDesktopHandler from './quickBooksDesktopHandler.ts';

// Todos los handlers deben exponer esta interfaz. La implementación puede
// devolver una sola página (QueryResult) cuando se le pasa pageToken, o bien
// devolver todos los registros (Record<string, unknown>[]) si no se pasa token.
export interface OriginHandler {
  syncTable(
    db: IExternalDB,
    table: ITable,
    pageToken?: string
  ): Promise<Record<string, unknown>[] | IQueryResult>;
}

//este map sigue el patrón Strategy, lo que permite agregar nuevos orígenes fácilmente a futuro
//funciona escondiendo la complejidad de cada origen en su propio handler y solo exponiendo una interfaz común
//esto permite que el código que usa los handlers no necesite cambiar al agregar nuevos orígenes
const originHandlers: Map<string, OriginHandler> = new Map([
  ['quickbooks_desktop', quickBooksDesktopHandler],
]);

export function getOriginHandler(typeOfOrigin: string) {
  const handler = originHandlers.get(typeOfOrigin);
  if (!handler) {
    throw new Error(`no existe método para manejo de origen: ${typeOfOrigin}`);
  }
  return handler;
}
