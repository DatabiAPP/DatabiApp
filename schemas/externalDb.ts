import { z } from 'zod';
import {
  AutomaticSyncModeEnum,
  DataSourceStatusEnum,
  SyncModeEnum,
  TypeOfOriginEnum,
  VirtualPopulationMethodEnum,
} from '@ikxvxn/databi-sharedtypes';
import {
  enumKeySchema,
  enumValueSchema,
  fieldPathSchema,
  httpUrlSchema,
  objectIdSchema,
  optionalTextSchema,
  queryIntSchema,
  safeJsonSchema,
  tableNameSchema,
  textSchema,
} from './common.js';

// El Client omite los campos sin valor, pero un `null` explícito significa lo mismo.
const nullable = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform(value => value ?? undefined);

const paramSchema = z.object({
  name: fieldPathSchema,
  alias: nullable(optionalTextSchema(200)),
  type: z.string().trim().min(1).max(50),
  sourceRef: nullable(z.string().max(200)),
  isKey: z.boolean().optional(),
  visible: z.boolean().optional(),
  configurationParam: z.boolean().optional(),
  populationMethod: enumKeySchema(VirtualPopulationMethodEnum).optional(),
});

const isoDate = z
  .string()
  .max(64)
  .refine(value => !Number.isNaN(Date.parse(value)), 'fecha inválida');

// Mapeo explícito de una tabla: solo estos campos llegan a MongoDB.
const tableFields = {
  alias: nullable(optionalTextSchema(200)),
  params: z.array(paramSchema).max(5000).optional(),
  virtualParamIds: z.array(z.string().max(64)).max(5000).optional(),
  lastSync: nullable(isoDate),
  initiallySynced: z.boolean().optional(),
  progressiveSyncField: nullable(z.string().max(200)),
};

export const tableSchema = z.object({ name: tableNameSchema, ...tableFields });
const tableUpdateSchema = z.object(tableFields);

const externalDbFields = {
  name: textSchema(200),
  typeOfOrigin: enumKeySchema(TypeOfOriginEnum),
  endpointUrl: httpUrlSchema,
  auth: safeJsonSchema().optional(),
  status: enumValueSchema(DataSourceStatusEnum).optional(),
  syncMode: nullable(enumValueSchema(SyncModeEnum)),
  automaticSyncMode: nullable(enumValueSchema(AutomaticSyncModeEnum)),
};

const tables = z.array(tableSchema).max(500);
const idParams = z.object({ id: objectIdSchema });
const tableParams = z.object({ externalDbId: objectIdSchema, tableName: tableNameSchema });

export const externalDbSchemas = {
  byId: { params: idParams },
  create: {
    body: z.object({
      ...externalDbFields,
      typeOfOrigin: externalDbFields.typeOfOrigin.optional(),
      companyId: objectIdSchema,
    }),
  },
  createFull: {
    body: z.object({
      ...externalDbFields,
      typeOfOrigin: externalDbFields.typeOfOrigin.optional(),
      companyId: objectIdSchema,
      tables: tables.optional(),
    }),
  },
  update: {
    params: idParams,
    body: z
      .object({
        name: externalDbFields.name.optional(),
        typeOfOrigin: externalDbFields.typeOfOrigin.optional(),
        endpointUrl: externalDbFields.endpointUrl.optional(),
        auth: externalDbFields.auth,
        status: externalDbFields.status,
        syncMode: externalDbFields.syncMode,
        automaticSyncMode: externalDbFields.automaticSyncMode,
        tables: tables.optional(),
      })
      .refine(body => Object.values(body).some(value => value !== undefined), 'el cuerpo no puede estar vacío'),
  },
  manualSync: {
    body: z.object({
      companyId: objectIdSchema,
      externalDbId: objectIdSchema,
      tables: z.array(tableNameSchema).min(1).max(500),
    }),
  },
  ping: {
    query: z.object({
      companyId: objectIdSchema,
      endpointUrl: httpUrlSchema,
      typeOfOrigin: enumKeySchema(TypeOfOriginEnum),
      token: z.string().max(4096).optional(),
    }),
  },
  addTable: {
    params: z.object({ externalDbId: objectIdSchema }),
    body: tableSchema,
  },
  updateTable: {
    params: tableParams,
    body: tableUpdateSchema.refine(
      body => Object.values(body).some(value => value !== undefined),
      'el cuerpo no puede estar vacío'
    ),
  },
  removeTable: { params: tableParams },
  upsertTables: {
    params: idParams,
    body: z.object({ tables: z.array(tableSchema).min(1).max(500) }),
  },
  syncCurrent: { params: idParams },
  syncRun: {
    params: z.object({ id: objectIdSchema, runId: objectIdSchema }),
  },
  syncRows: {
    params: z.object({
      id: objectIdSchema,
      runId: objectIdSchema,
      tableName: tableNameSchema,
    }),
    query: z.object({
      page: queryIntSchema(1, 1_000_000).optional(),
      pageSize: queryIntSchema(1, 100).optional(),
    }),
  },
  syncHistory: {
    params: idParams,
    query: z.object({
      page: queryIntSchema(1, 1_000_000).optional(),
      pageSize: queryIntSchema(1, 100).optional(),
    }),
  },
  activityHistory: {
    params: idParams,
    query: z.object({
      page: queryIntSchema(1, 1_000_000).optional(),
      pageSize: queryIntSchema(1, 100).optional(),
    }),
  },
  syncRetry: {
    params: z.object({
      id: objectIdSchema,
      runId: objectIdSchema,
      tableName: tableNameSchema,
    }),
  },
};
