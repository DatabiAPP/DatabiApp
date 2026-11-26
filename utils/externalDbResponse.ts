import type { DataSourceDetailResponse, DataSourceListTable } from '@ikxvxn/databi-sharedtypes';
import type { Document } from 'mongoose';

type SerializedSource = Omit<DataSourceDetailResponse, 'createdAt' | 'tables'> & {
  createdAt?: Date | string | null;
  tables: Array<Omit<DataSourceListTable, 'lastSync'> & { lastSync?: Date | string | null }> | null;
};

export function serializeExternalDb(source: Pick<Document, 'toJSON'>): DataSourceDetailResponse {
  const { createdAt, tables, ...rest } = source.toJSON<SerializedSource>({
    flattenObjectIds: true,
  });
  return {
    ...rest,
    ...(createdAt !== undefined && {
      createdAt: createdAt instanceof Date ? createdAt.toJSON() : createdAt,
    }),
    tables: tables == null ? tables : tables.map(({ lastSync, ...table }) => ({
      ...table,
      ...(lastSync !== undefined && {
        lastSync: lastSync instanceof Date ? lastSync.toJSON() : lastSync,
      }),
    })),
  };
}
