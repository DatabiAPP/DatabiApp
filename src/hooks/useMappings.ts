import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '@/hooks/useStore';
import type { MappingsState, TableMapping } from '@/store/mappingsSlice';
import {
  initTableAction,
  removeTableAction,
  toggleFieldAction,
  updateFieldAction,
  setTableMappingsAction,
  resetAction,
} from '@/store/mappingsSlice';

export function useMappings() {
  const dispatch = useAppDispatch();
  const mappings = useAppSelector((s) => s.mappings as MappingsState);

  const initializeTableMappings = useCallback(
    (tableKey: string, fields: string[]) => {
      dispatch(initTableAction({ table: tableKey, fields }));
    },
    [dispatch]
  );

  const removeTableMappings = useCallback(
    (tableKey: string) => dispatch(removeTableAction({ table: tableKey })),
    [dispatch]
  );

  const toggleFieldEnabled = useCallback(
    (tableKey: string, fieldKey: string) =>
      dispatch(toggleFieldAction({ table: tableKey, fieldKey })),
    [dispatch]
  );

  const updateFieldAlias = useCallback(
    (tableKey: string, fieldKey: string, alias: string) =>
      dispatch(updateFieldAction({ table: tableKey, fieldKey, field: 'alias', value: alias })),
    [dispatch]
  );

  const resetMappings = useCallback(() => dispatch(resetAction()), [dispatch]);

  const setMappingsFromData = useCallback(
    (tableKey: string, tableMappings: TableMapping[]) => {
      dispatch(setTableMappingsAction({ table: tableKey, mappings: tableMappings }));
    },
    [dispatch]
  );

  const selectFieldMappings = useCallback(
    (tableKey: string): TableMapping[] => mappings[tableKey] || [],
    [mappings]
  );

  return {
    mappings,
    initializeTableMappings,
    removeTableMappings,
    toggleFieldEnabled,
    updateFieldAlias,
    resetMappings,
    setMappingsFromData,
    selectFieldMappings,
  } as const;
}
