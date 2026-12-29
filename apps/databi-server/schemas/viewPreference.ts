import { z } from 'zod';
import { fieldPathSchema, objectIdSchema } from './common.js';
import { reportAmountScaleSchema, reportNumberFormatSchema } from '../reports/reportNumberFormat.js';

const viewKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(
    value => !value.includes('$') && !/[\u0000-\u001F\u007F]/.test(value),
    'clave de vista no permitida'
  );

const viewTypeSchema = z.enum(['table', 'report']);

const params = z.object({
  viewType: viewTypeSchema,
  externalDbId: objectIdSchema,
  viewKey: viewKeySchema,
});

export const viewPreferenceSchemas = {
  byView: { params },
  update: {
    params,
    body: z.union([
      z.strictObject({
        hiddenColumnKeys: z.array(fieldPathSchema).max(500),
        columnOrder: z.array(fieldPathSchema).max(500).optional(),
      }),
      z.strictObject({ numberFormat: reportNumberFormatSchema }),
      z.strictObject({ amountScale: reportAmountScaleSchema }),
    ]),
  },
};

export type ViewPreferenceParams = z.infer<typeof params>;
