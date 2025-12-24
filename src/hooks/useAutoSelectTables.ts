import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type Dispatch,
  type SetStateAction,
} from 'react';

interface TableItem {
  key: string;
  label: string;
}

import { DataSourceStatusEnum } from '@ikxvxn/databi-sharedtypes';

export function useAutoSelectTables(
  tables: TableItem[],
  selectedProvider: number | undefined,
  connectionStatus: DataSourceStatusEnum
): {
  selectedTables: string[];
  setSelectedTables: Dispatch<SetStateAction<string[]>>;
  toggleTable: (tableKey: string) => void;
} {
  const [selectedTables, setSelectedTablesState] = useState<string[]>(() => []);
  const selectedTablesRef = useRef<string[]>([]);

  const setSelectedTables = useCallback((next: SetStateAction<string[]>) => {
    if (typeof next === 'function') {
      setSelectedTablesState((prev) => {
        const computed = (next as (p: string[]) => string[])(prev);
        selectedTablesRef.current = computed;
        return computed;
      });
    } else {
      selectedTablesRef.current = next;
      setSelectedTablesState(next);
    }
  }, []);

  const autoSelectedRef = useRef(false);
  const prevProviderRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    autoSelectedRef.current = false;
  }, [selectedProvider, connectionStatus]);

  useEffect(() => {
    const prev = selectedTablesRef.current;
    const tableKeys = new Set(tables.map((t) => t.key));
    const filtered = prev.filter((k) => tableKeys.has(k));

    const providerChanged = prevProviderRef.current !== selectedProvider;

    let result: string[];
    if (providerChanged && tables.length > 0) {
      autoSelectedRef.current = true;
      result = tables.map((t) => t.key);
    } else if (
      (prev.length === 0 || filtered.length === 0) &&
      tables.length > 0 &&
      !autoSelectedRef.current
    ) {
      autoSelectedRef.current = true;
      result = tables.map((t) => t.key);
    } else {
      result = filtered;
    }

    selectedTablesRef.current = result;
    setSelectedTables(result);
    prevProviderRef.current = selectedProvider;
  }, [tables, selectedProvider, connectionStatus]);

  const toggleTable = useCallback(
    (tableKey: string) => {
      const prev = selectedTablesRef.current;
      const next = prev.includes(tableKey)
        ? prev.filter((t) => t !== tableKey)
        : [...prev, tableKey];
      selectedTablesRef.current = next;
      setSelectedTables(next);
    },
    [setSelectedTables]
  );

  return { selectedTables, setSelectedTables, toggleTable } as const;
}
