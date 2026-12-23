import { z } from 'zod';
import {
  VirtualParameterStatusEnum,
  VirtualParameterTypeEnum,
  VirtualPopulationMethodEnum,
  VirtualSyncMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import {
  enumKeySchema,
  fieldNameSchema,
  objectIdSchema,
  multilineTextSchema,
  queryListSchema,
  safeJsonSchema,
  tableNameSchema,
} from './common.js';
import { IMPORTED_AT_FIELD } from '../utils/importDateMetadata.js';

const virtualParamNameSchema = fieldNameSchema.refine(
  name => name !== IMPORTED_AT_FIELD,
  'Nombre reservado por el sistema'
);

// El nombre del parámetro se convierte en una CLAVE de los documentos de la tabla (`$set`/`$unset`):
// `fieldNameSchema` impide `$` y `.`, que la volverían un operador o una ruta anidada.
const parameterFields = {
  parameterType: enumKeySchema(VirtualParameterTypeEnum),
  populationMethod: enumKeySchema(VirtualPopulationMethodEnum),
  categories: z.array(z.string().trim().max(200)).max(500),
  discreteCount: z.number().int().min(0).max(100_000),
  syncMethod: enumKeySchema(VirtualSyncMethodEnum),
  defaultValue: safeJsonSchema({ maxDepth: 4, maxNodes: 1000 }),
  expression: z.string().max(1000),
};

const idParams = z.object({ id: objectIdSchema });

export const virtualParamSchemas = {
  create: {
    body: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      name: virtualParamNameSchema,
      parameterType: parameterFields.parameterType,
      populationMethod: parameterFields.populationMethod,
      categories: parameterFields.categories.optional(),
      discreteCount: parameterFields.discreteCount.optional(),
      syncMethod: parameterFields.syncMethod.optional(),
      defaultValue: parameterFields.defaultValue.optional(),
      expression: parameterFields.expression.optional(),
    }),
  },
  byId: { params: idParams },
  list: {
    query: z.object({
      externalDbId: objectIdSchema.optional(),
      externalDbIds: queryListSchema(objectIdSchema, 100).optional(),
      tableName: tableNameSchema.optional(),
    }),
  },
  update: {
    params: idParams,
    // `name`, `externalDbId` y `tableName` no se pueden cambiar: ni siquiera se aceptan.
    body: z
      .object({
        parameterType: parameterFields.parameterType.optional(),
        populationMethod: parameterFields.populationMethod.optional(),
        categories: parameterFields.categories.optional(),
        discreteCount: parameterFields.discreteCount.optional(),
        syncMethod: parameterFields.syncMethod.optional(),
        defaultValue: parameterFields.defaultValue.optional(),
        expression: parameterFields.expression.optional(),
        status: enumKeySchema(VirtualParameterStatusEnum).optional(),
        errorMessage: multilineTextSchema(2000).optional(),
      })
      .refine(body => Object.values(body).some(value => value !== undefined), 'el cuerpo no puede estar vacío'),
  },
  renameCategory: {
    params: idParams,
    body: z.object({
      oldValue: z.string().trim().min(1).max(200),
      newValue: z.string().trim().min(1).max(200),
      expectedRevision: z.number().int().min(0).max(1_000_000_000),
    }),
  },
  upload: { params: idParams },
  uploadAll: { params: z.object({ externalDbId: objectIdSchema, tableName: tableNameSchema }) },
};