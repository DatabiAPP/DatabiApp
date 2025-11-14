import type { IExternalDB } from '../interfaces/externalDbInterfaces.ts';
export interface IQueryResult {
  data: Record<string, unknown>[];
  db: IExternalDB;
  sql: string;
  nextPageToken: string | undefined;
}
