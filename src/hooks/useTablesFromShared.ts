import { useMemo } from 'react';
import {
  defaultTablesByExternalDb,
  ITablexParamsSuggestions,
  TypeOfOriginEnum,
  DataSourceStatusEnum,
} from '@ikxvxn/databi-sharedtypes';

interface TableItem {
  key: string;
  label: string;
}

interface FieldInfo {
  name: string;
}

export function useTablesFromShared(selectedProvider: string) {
  const tablesFromShared = useMemo<ITablexParamsSuggestions[]>(() => {
    if (!selectedProvider) return [];
    const enumObj = TypeOfOriginEnum as unknown as Record<string, string | number>;

    // direct key lookup (selectedProvider is enum key)
    if (enumObj[selectedProvider] !== undefined) {
      const enumKey = String(enumObj[selectedProvider]);
      const dbMap = defaultTablesByExternalDb as unknown as Record<
        string,
        ITablexParamsSuggestions[]
      >;
      return dbMap[enumKey] || [];
    }

    // otherwise try to find a key whose value matches selectedProvider (selectedProvider is enum value)
    const foundKey = (Object.keys(enumObj) as string[]).find(
      (k) => String(enumObj[k]) === selectedProvider
    );
    if (!foundKey) return [];

    const dbMap = defaultTablesByExternalDb as unknown as Record<
      string,
      ITablexParamsSuggestions[]
    >;
    return dbMap[foundKey] || [];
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
