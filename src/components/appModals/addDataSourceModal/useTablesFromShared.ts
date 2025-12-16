'use client';

import { useMemo } from 'react';
import {
  defaultTablesByExternalDb,
  ITablexParamsSuggestions,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';

export function useTablesFromShared(selectedProvider: string, connectionStatus: string) {
  const tablesFromShared = useMemo<ITablexParamsSuggestions[]>(() => {
    if (!selectedProvider || connectionStatus === 'inactive') return [];
    const enumKey = (TypeOfOriginEnum as any)[selectedProvider as string];
    if (enumKey === undefined) return [];
    return (defaultTablesByExternalDb as any)[enumKey] || [];
  }, [selectedProvider, connectionStatus]);

  const tables = useMemo(() => {
    return tablesFromShared.length
      ? tablesFromShared.map((t) => ({ key: t.table, label: t.table }))
      : [];
  }, [tablesFromShared]);

  const sampleFields = useMemo(() => {
    const m: Record<string, string[]> = {};
    tablesFromShared.forEach((t) => {
      m[t.table] = t.fields.map((f: any) => f.name);
    });
    return m;
  }, [tablesFromShared]);

  return { tables, sampleFields };
}
