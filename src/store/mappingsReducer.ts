import {
  INIT_TABLE,
  REMOVE_TABLE,
  TOGGLE_FIELD,
  UPDATE_FIELD,
  SET_MAPPINGS,
  RESET,
} from './mappingActions';

export type TableMapping = { originalField: string; alias: string; enabled?: boolean };
export type MappingsState = Record<string, TableMapping[]>;

export type Action =
  | { type: typeof INIT_TABLE; table: string; fields: string[] }
  | { type: typeof REMOVE_TABLE; table: string }
  | { type: typeof TOGGLE_FIELD; table: string; fieldKey: string }
  | {
      type: typeof UPDATE_FIELD;
      table: string;
      fieldKey: string;
      field: 'alias';
      value: string;
    }
  | { type: typeof SET_MAPPINGS; mappings: MappingsState }
  | { type: typeof RESET };

export const mappingsReducer = (state: MappingsState, action: Action): MappingsState => {
  switch (action.type) {
    case INIT_TABLE: {
      const defaultMappings = (action.fields || []).map((name) => ({
        originalField: name,
        alias: name,
        enabled: true,
      }));
      return { ...state, [action.table]: defaultMappings };
    }
    case REMOVE_TABLE: {
      if (!Object.prototype.hasOwnProperty.call(state, action.table)) return state;
      const copy = { ...state };
      delete copy[action.table];
      return copy;
    }

    case TOGGLE_FIELD: {
      const arr = state[action.table] || [];
      return {
        ...state,
        [action.table]: arr.map((m) =>
          m.originalField === action.fieldKey ? { ...m, enabled: !m.enabled } : m
        ),
      };
    }
    case UPDATE_FIELD: {
      const arr = state[action.table] || [];
      return {
        ...state,
        [action.table]: arr.map((m) =>
          m.originalField === action.fieldKey
            ? ({ ...m, [action.field]: action.value } as TableMapping)
            : m
        ),
      };
    }
    case SET_MAPPINGS:
      return { ...action.mappings };
    case RESET:
      return {};
    default:
      return state;
  }
};

export default mappingsReducer;
