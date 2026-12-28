import { z } from 'zod';
import { VirtualParameterTypeEnum } from '@ikxvxn/databi-sharedtypes';
import {
  enumKeySchema,
  fieldNameSchema,
  fieldPathSchema,
  objectIdSchema,
  queryIntSchema,
  queryListSchema,
  safeJsonSchema,
  tableNameSchema,
} from './common.js';

const tableParams = z.object({ externalDbId: objectIdSchema, tableName: tableNameSchema });

// Un valor de fila nunca es una clave de operador; la clave de la fila viaja en la URL.
const rowKeySchema = z
  .string()
  .min(1)
  .max(500)
  .refine(v => !/[\u0000-\u001F\u007F]/.test(v), 'clave de fila no permitida');

export const tableDataSchemas = {
  list: {
    params: tableParams,
    query: z.object({
      page: queryIntSchema(1, 1_000_000).optional(),
      // El servicio recorta al máximo permitido; aquí solo se exige un entero razonable.
      limit: queryIntSchema(1, 100_000).optional(),
      sortBy: fieldPathSchema.optional(),
      sortOrder: z.enum(['asc', 'desc']).optional(),
      search: z.string().max(200).optional(),
      searchColumns: queryListSchema(fieldPathSchema, 200).optional(),
      importDate: z.string().max(10).optional(),
      timeZone: z.string().max(100).optional(),
      incompleteOnly: z.enum(['true', 'false']).optional(),
      customerTree: z.enum(['true', 'false']).optional(),
      missingRequiredParameter: fieldNameSchema.optional(),
    }),
  },
  table: { params: tableParams },
  parameterTemplate: {
    params: tableParams,
    query: z.object({
      parameterName: fieldNameSchema,
      parameterType: enumKeySchema(VirtualParameterTypeEnum),
      categories: queryListSchema(z.string().max(200), 500).optional(),
      discreteCount: queryIntSchema(0, 100_000).optional(),
    }),
  },
  missingCount: {
    params: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      paramName: fieldPathSchema,
    }),
  },
  paramSuggestions: {
    params: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      paramName: fieldNameSchema,
    }),
    query: z.object({
      search: z.string().max(200).optional(),
      limit: queryIntSchema(1, 100).optional(),
    }),
  },
  updateRow: {
    params: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      rowKey: rowKeySchema,
    }),
    body: z.object({
      values: z
        .record(z.string().min(1).max(200), safeJsonSchema({ maxDepth: 4, maxNodes: 200 }))
        .refine(
          values => Object.keys(values).length > 0 && Object.keys(values).length <= 200,
          'sin valores'
      ),
    }),
  },
  updateParameterCell: {
    params: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      rowKey: rowKeySchema,
      parameterId: objectIdSchema,
    }),
    body: z.object({
      value: safeJsonSchema({ maxDepth: 4, maxNodes: 200 }),
      expectedRevision: z.number().int().min(0).max(1_000_000_000).optional(),
    }),
  },
  updateParameterBatch: {
    params: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      parameterId: objectIdSchema,
    }),
    body: z
      .object({
        recordIds: z.array(rowKeySchema).max(500).optional(),
        applyToAll: z.boolean().optional(),
        excludedIds: z.array(rowKeySchema).max(500).optional(),
        search: z.string().max(200).optional(),
        incompleteOnly: z.boolean().optional(),
        missingRequiredParameter: fieldNameSchema.optional(),
        value: safeJsonSchema({ maxDepth: 4, maxNodes: 200 }),
        recordValues: z
          .record(rowKeySchema, safeJsonSchema({ maxDepth: 4, maxNodes: 200 }))
          .optional(),
        expectedRevisions: z
          .record(rowKeySchema, z.number().int().min(0).max(1_000_000_000))
          .optional(),
      })
      .refine(
        (data) => data.applyToAll === true || (data.recordIds !== undefined && data.recordIds.length > 0),
        { message: 'recordIds or applyToAll is required' }
      ),
  },
  recordRead: {
    params: z.object({
      externalDbId: objectIdSchema,
      tableName: tableNameSchema,
      rowKey: rowKeySchema,
    }),
  },
};
