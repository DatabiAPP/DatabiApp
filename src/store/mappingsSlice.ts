import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export type TableMapping = { originalField: string; alias: string; enabled?: boolean };
export type MappingsState = Record<string, TableMapping[]>;

const initialState: MappingsState = {};

const createDefaultMappings = (fields: string[]): TableMapping[] =>
  (fields || []).map((name) => ({ originalField: name, alias: name, enabled: true }));

const mappingsSlice = createSlice({
  name: 'mappings',
  initialState,
  reducers: {
    initTable(state, action: PayloadAction<{ table: string; fields: string[] }>) {
      const { table, fields } = action.payload;
      state[table] = createDefaultMappings(fields);
    },
    removeTable(state, action: PayloadAction<{ table: string }>) {
      const { table } = action.payload;
      if (Object.prototype.hasOwnProperty.call(state, table)) {
        delete state[table];
      }
    },
    toggleField(state, action: PayloadAction<{ table: string; fieldKey: string }>) {
      const { table, fieldKey } = action.payload;
      const arr = state[table] || [];
      state[table] = arr.map((m) =>
        m.originalField === fieldKey ? { ...m, enabled: !m.enabled } : m
      );
    },
    updateField(
      state,
      action: PayloadAction<{ table: string; fieldKey: string; field: 'alias'; value: string }>
    ) {
      const { table, fieldKey, field, value } = action.payload;
      const arr = state[table] || [];
      state[table] = arr.map((m) =>
        m.originalField === fieldKey ? ({ ...m, [field]: value } as TableMapping) : m
      );
    },
    setMappings(state, action: PayloadAction<MappingsState>) {
      return { ...action.payload } as MappingsState;
    },
    setTableMappings(state, action: PayloadAction<{ table: string; mappings: TableMapping[] }>) {
      const { table, mappings } = action.payload;
      state[table] = mappings;
    },
    reset() {
      return {} as MappingsState;
    },
  },
});

export const {
  initTable: initTableAction,
  removeTable: removeTableAction,
  toggleField: toggleFieldAction,
  updateField: updateFieldAction,
  setMappings: setMappingsAction,
  setTableMappings: setTableMappingsAction,
  reset: resetAction,
} = mappingsSlice.actions;

export default mappingsSlice.reducer;
