import type { IExternalDb } from './externalDb.js';
export interface IQueryResult {
    data: Record<string, unknown>[];
    db: IExternalDb;
    sql: string;
    nextPageToken: string | undefined;
}
