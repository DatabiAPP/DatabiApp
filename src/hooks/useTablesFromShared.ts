import { useMemo } from 'react';
import { defaultTablesByExternalDb, ITablexParamsSuggestions } from '@ikxvxn/databi-sharedtypes';

interface TableItem {
  key: string;
  label: string;
}

interface FieldInfo {
  name: string;
}

// defaultTablesByExternalDb está indexado por el valor numérico del enum como string
type DbMapType = Record<string, ITablexParamsSuggestions[]>;

export function useTablesFromShared(selectedProvider?: number) {
  const tablesFromShared = useMemo<ITablexParamsSuggestions[]>(() => {
    if (selectedProvider == null) return [];

    const dbMap = defaultTablesByExternalDb as DbMapType;
    return dbMap[String(selectedProvider)] ?? [];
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
