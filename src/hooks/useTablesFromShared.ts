import { useMemo } from 'react';
import { defaultTablesByExternalDb, ITablexParamsSuggestions } from '@ikxvxn/databi-sharedtypes';

interface TableItem {
  key: string;
  label: string;
}

interface FieldInfo {
  name: string;
}

export function useTablesFromShared(selectedProvider?: number) {
  const tablesFromShared = useMemo<ITablexParamsSuggestions[]>(() => {
    if (selectedProvider == null) return [];

    const dbMap = defaultTablesByExternalDb as unknown as Record<
      string,
      ITablexParamsSuggestions[]
    >;

    const numericKey = String(selectedProvider);
    return dbMap[numericKey] ?? [];
  }, [selectedProvider]);

  const tables = useMemo<TableItem[]>(() => {
    return tablesFromShared.length
      ? tablesFromShared.map((t: ITablexParamsSuggestions) => ({ key: t.table, label: t.table }))
      : [];
  }, [tablesFromShared]);

  const sampleFields = useMemo(() => {
    const m: Record<string, string[]> = {};
    tablesFromShared.forEach((t: ITablexParamsSuggestions) => {
      m[t.table] = (t.fields as FieldInfo[]).map((f) => f.name);
    });
    return m;
  }, [tablesFromShared]);

  return { tables, sampleFields } as const;
}
