import { Schema } from 'mongoose';
import { decrypt } from './encryptationUtils.ts';
import {
  DataSourceStatusEnum,
  SyncModeEnum,
  AutomaticSyncModeEnum,
  CompanyTypeEnum,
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
  return params.map((param) => {
    if (param.alias && param.alias === param.name) {
      const { alias, ...rest } = param;
      return rest;
    }
    return param;
  });
}

// Sanitiza tablas: aplica sanitizeParams a cada tabla
function sanitizeTables(tables: any[] | undefined): any[] | undefined {
  if (!tables) return tables;
  return tables.map((table) => ({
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
      
      // Sanitizar tablas y params (eliminar alias redundantes)
      if (ret && ret.tables) {
        ret.tables = sanitizeTables(ret.tables);
      }
      
      return ret;
    },
  });
}
