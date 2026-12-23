import { z } from 'zod';
import { reportAmountScaleSchema, reportNumberFormatSchema } from '../reports/reportNumberFormat.js';
import {
  fieldPathSchema,
  objectIdSchema,
  optionalTextSchema,
  safeJsonRecordArraySchema,
  safeJsonRecordSchema,
  textSchema,
} from './common.js';

export const reportKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, 'clave de reporte inválida');

// Un valor de filtro por parámetro es un escalar: nunca un objeto (que podría llevar operadores).
const filterScalar = z.union([z.string().max(500), z.number().finite(), z.boolean(), z.null()]);

const columnList = z.array(z.string().trim().min(1).max(100)).max(500);
const exportColumns = z
  .array(
    z.object({
      key: z.string().max(200),
      label: z.string().max(500),
      format: z.enum(['currency', 'number', 'percent']).optional(),
    })
  )
  .max(500);

const reportRequest = {
  externalDbId: objectIdSchema,
  filters: safeJsonRecordSchema().default({}),
  currency: z.string().trim().max(20).optional(),
  groupBy: fieldPathSchema.optional(),
  filterBy: z.record(fieldPathSchema, filterScalar).optional(),
  comparison: z
    .object({
      enabled: z.boolean().optional(),
      offsetYears: z.number().int().min(0).max(50).optional(),
      years: z.array(z.number().int().min(1900).max(2200)).max(20).optional(),
    })
    .optional(),
  search: z.string().max(200).optional(),
  sortBy: fieldPathSchema.optional(),
  sortDirection: z.enum(['asc', 'desc']).optional(),
  page: z.number().int().min(1).max(1_000_000).optional(),
  pageSize: z.number().int().min(1).max(100_000).optional(),
};

const keyParams = z.object({ reportKey: reportKeySchema });
const idParams = z.object({ id: objectIdSchema });

const templateFields = {
  name: textSchema(200),
  module: optionalTextSchema(100),
  reportKey: reportKeySchema,
  externalDbId: objectIdSchema,
  filters: safeJsonRecordSchema(),
};

const exportSection = z.object({
  title: z.string().max(500),
  columns: exportColumns,
  rows: safeJsonRecordArraySchema(),
  kind: z.enum(['table', 'comparison']).optional(),
});

const snapshotBody = z.object({
  format: z.enum(['xlsx', 'pdf']),
  numberFormat: reportNumberFormatSchema.optional(),
  amountScale: reportAmountScaleSchema.optional(),
  reportKey: reportKeySchema.optional(),
  externalDbId: objectIdSchema.optional(),
  reportName: optionalTextSchema(200).optional(),
  filters: safeJsonRecordSchema().optional(),
  visibleColumns: columnList.optional(),
  rows: safeJsonRecordArraySchema().optional(),
  columns: exportColumns.optional(),
  sections: z.array(exportSection).max(50).optional(),
});

export const reportSchemas = {
  catalog: { query: z.object({ externalDbId: objectIdSchema.optional() }) },
  run: { params: keyParams, body: z.object(reportRequest) },
  exportFile: {
    params: keyParams,
    body: z.object({
      ...reportRequest,
      format: z.enum(['csv', 'xlsx', 'pdf', 'print']),
      numberFormat: reportNumberFormatSchema.optional(),
      amountScale: reportAmountScaleSchema.optional(),
      visibleColumns: columnList.optional(),
      sections: z.array(exportSection).min(1).max(50).optional(),
    }),
  },
};

export const reportTemplateSchemas = {
  list: { query: z.object({ companyId: objectIdSchema }) },
  listSnapshots: { query: z.object({ companyId: objectIdSchema }) },
  bulkSnapshots: {
    body: z.object({
      snapshotIds: z.array(objectIdSchema).min(1).max(100),
    }),
  },
  create: {
    body: z.object({
      ...templateFields,
      module: templateFields.module.optional(),
      filters: templateFields.filters.default({}),
    }),
  },
  byId: { params: idParams },
  downloadSnapshot: {
    params: idParams,
    query: z.object({ purpose: z.enum(['preview', 'download']).default('download') }),
  },
  update: {
    params: idParams,
    body: z
      .object({
        name: templateFields.name.optional(),
        module: templateFields.module.optional(),
        reportKey: templateFields.reportKey.optional(),
        externalDbId: templateFields.externalDbId.optional(),
        filters: templateFields.filters.optional(),
      })
      .refine(
        body => Object.values(body).some(value => value !== undefined),
        'el cuerpo no puede estar vacío'
      ),
  },
  // Misma validación para `POST /snapshots` y `POST /:templateId/snapshots`.
  createSnapshot: {
    params: z.object({ templateId: objectIdSchema.optional() }),
    body: snapshotBody,
  },
};
