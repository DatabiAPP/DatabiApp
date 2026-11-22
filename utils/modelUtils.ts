import { Schema } from 'mongoose';
import { decrypt } from './encryptationUtils.js';
import {
  DataSourceStatusEnum,
  SyncModeEnum,
  AutomaticSyncModeEnum,
  CompanyTypeEnum,
  defaultTablesByExternalDb,
  TypeOfOriginEnum,
} from '@ikxvxn/databi-sharedtypes';

// Convierte valor numérico de enum a su key string
function enumNumToKey<T extends Record<string, string | number>>(
  enumObj: T,
  value: number | undefined
): string | undefined {
  if (value === undefined || value === null) return undefined;
  const entries = Object.entries(enumObj);
  for (const [key, val] of entries) {
    if (val === value && typeof key === 'string' && isNaN(Number(key))) {
      return key;
    }
  }
  return undefined;
}

// Sanitiza params: elimina alias si es igual al name
function sanitizeParams(params: any[] | undefined): any[] | undefined {
  if (!params) return params;
  return params.map(param => {
    if (param.alias && param.alias === param.name) {
      const { alias, ...rest } = param;
      return rest;
    }
    return param;
  });
}

/**
 * Resuelve el string `typeOfOrigin` guardado en Mongo (ej. "quickbooks_desktop")
 * a su valor numérico de `TypeOfOriginEnum`, usado como clave en los catálogos
 * de sharedtypes (`defaultTablesByExternalDb`, `tableAliasesByExternalDb`).
 */
export function resolveOriginKey(
  typeOfOrigin: string | number | undefined
): TypeOfOriginEnum | undefined {
  if (typeOfOrigin === undefined || typeOfOrigin === null) return undefined;

  if (typeof typeOfOrigin === 'number') {
    return Object.values(TypeOfOriginEnum).includes(typeOfOrigin)
      ? (typeOfOrigin as TypeOfOriginEnum)
      : undefined;
  }

  const numericOrigin = Number(typeOfOrigin);
  if (typeOfOrigin.trim() !== '' && Number.isInteger(numericOrigin)) {
    return Object.values(TypeOfOriginEnum).includes(numericOrigin)
      ? (numericOrigin as TypeOfOriginEnum)
      : undefined;
  }

  const namedOrigin = (TypeOfOriginEnum as unknown as Record<string, number | undefined>)[
    typeOfOrigin
  ];
  return namedOrigin === undefined ? undefined : (namedOrigin as TypeOfOriginEnum);
}

//NOTA: Esto debe borrarse a futuro
export function normalizeTypeOfOrigin(typeOfOrigin: unknown): string | undefined {
  if (typeOfOrigin === 'quick_books_desktop') return 'quickbooks_desktop';
  return typeof typeOfOrigin === 'string' ? typeOfOrigin : undefined;
}

/**
 * Nombres de campos marcados como `configurationParam: true` en la metadata
 * de @ikxvxn/databi-sharedtypes para un origen y tabla dados.
 *
 * Esta es la única fuente de verdad: los flags `configurationParam`/`visible`
 * NO se persisten en Mongo (ParamSchema no los declara, y Mongoose descarta en
 * modo strict cualquier campo no declarado), así que nunca se leen desde `table.params`.
 */
export function getConfigurationParamFieldNames(
  typeOfOrigin: string | undefined,
  tableName: string
): ReadonlySet<string> {
  const origin = resolveOriginKey(typeOfOrigin);
  if (origin === undefined) return new Set();

  const table = defaultTablesByExternalDb[origin as TypeOfOriginEnum]?.find(
    t => t.table === tableName
  );
  const hidden = new Set<string>();
  for (const field of table?.fields ?? []) {
    if (field.configurationParam === true) hidden.add(field.name);
  }
  return hidden;
}

/**
 * Nombres de campos marcados como `visible: true` en sharedtypes para un origen y tabla dados.
 * Mismo motivo que `getConfigurationParamFieldNames`: `visible` no se persiste en `table.params`.
 */
export function getVisibleFieldNames(
  typeOfOrigin: string | undefined,
  tableName: string
): ReadonlySet<string> {
  const origin = resolveOriginKey(typeOfOrigin);
  if (origin === undefined) return new Set();

  const table = defaultTablesByExternalDb[origin as TypeOfOriginEnum]?.find(
    t => t.table === tableName
  );
  const visible = new Set<string>();
  for (const field of table?.fields ?? []) {
    if (field.visible === true) visible.add(field.name);
  }
  return visible;
}

/** Filtra un arreglo de params, excluyendo los marcados como configurationParam en sharedtypes. */
export function filterConfigurationParams<T extends { name: string }>(
  params: T[] | undefined,
  typeOfOrigin: string | undefined,
  tableName: string
): T[] {
  const hidden = getConfigurationParamFieldNames(typeOfOrigin, tableName);
  return hidden.size === 0 ? params ?? [] : (params ?? []).filter(p => !hidden.has(p.name));
}

/**
 * Elimina de un registro de datos las claves marcadas como configurationParam en sharedtypes.
 * `keepFieldNames` excluye del borrado nombres que correspondan a VirtualParams: un VirtualParam
 * puede reutilizar el nombre de un campo por defecto oculto (p. ej. enriquecer `CurrencyId`),
 * y ese valor sí debe llegar al cliente.
 */
export function removeConfigurationParamFields<T extends Record<string, unknown>>(
  row: T,
  typeOfOrigin: string | undefined,
  tableName: string,
  keepFieldNames?: Iterable<string>
): T {
  const hidden = new Set(getConfigurationParamFieldNames(typeOfOrigin, tableName));
  for (const name of keepFieldNames ?? []) {
    hidden.delete(name);
  }
  if (hidden.size === 0) return row;

  const result = { ...row };
  for (const key of hidden) {
    delete result[key];
  }
  return result;
}

// Sanitiza tablas: aplica sanitizeParams a cada tabla
function sanitizeTables(tables: any[] | undefined): any[] | undefined {
  if (!tables) return tables;
  return tables.map(table => ({
    ...table,
    params: sanitizeParams(table.params),
  }));
}

// Middleware de entrada: sanitiza tablas antes de guardar
export function externalDbInputSanitizer(schema: Schema) {
  // Pre-save: sanitizar tablas en el documento
  schema.pre('save', function (next) {
    const doc = this as any;
    if (doc.tables) {
      doc.tables = sanitizeTables(doc.tables);
    }
    next();
  });

  // Pre-findOneAndUpdate: sanitizar tablas en updates
  schema.pre('findOneAndUpdate', function (next) {
    const update: any = this.getUpdate();

    // Sanitizar $push de tablas
    if (update?.$push?.tables) {
      const table = update.$push.tables;
      if (table && table.params) {
        update.$push.tables = {
          ...table,
          params: sanitizeParams(table.params),
        };
      }
    }

    // Sanitizar $set de params en tablas
    if (update?.$set?.['tables.$.params']) {
      update.$set['tables.$.params'] = sanitizeParams(update.$set['tables.$.params']);
    }

    this.setUpdate(update);
    next();
  });

  // Pre-insertMany: sanitizar tablas en cada documento
  schema.pre('insertMany', function (next, docs: any[]) {
    for (const doc of docs) {
      if (doc.tables) {
        doc.tables = sanitizeTables(doc.tables);
      }
    }
    next();
  });
}

export function externalBdTransformer(schema: Schema) {
  schema.set('toJSON', {
    virtuals: true,
    versionKey: false,
    transform: function (_doc: any, ret: any) {
      // Desencriptar endpointUrl si existe
      if (ret && ret.endpointUrl) {
        ret.endpointUrl = decrypt(ret.endpointUrl);
      }

      // Transformar _id a id (como string)
      if (ret && ret._id) {
        ret.id = String(ret._id);
        delete ret._id;
      }

      // Convertir enums numéricos a strings para el cliente
      if (ret && typeof ret.status === 'number') {
        ret.status = enumNumToKey(DataSourceStatusEnum, ret.status);
      }
      if (ret && typeof ret.syncMode === 'number') {
        ret.syncMode = enumNumToKey(SyncModeEnum, ret.syncMode);
      }
      if (ret && typeof ret.automaticSyncMode === 'number') {
        ret.automaticSyncMode = enumNumToKey(AutomaticSyncModeEnum, ret.automaticSyncMode);
      }
      if (ret && typeof ret.companyType === 'number') {
        ret.companyType = enumNumToKey(CompanyTypeEnum, ret.companyType);
      }
      // Sanitizar tablas y params (eliminar alias redundantes y campos ocultos)
      if (ret && ret.tables) {
        ret.tables = (sanitizeTables(ret.tables) ?? [])
          .filter((table: any) => table.visible !== false)
          .map(({ importCheckpoints: _importCheckpoints, ...table }: any) => ({
            ...table,
            params: filterConfigurationParams(table.params, ret.typeOfOrigin, table.name),
          }));
      }

      return ret;
    },
  });
}
