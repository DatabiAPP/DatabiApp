import { z } from 'zod';
import { fieldNameSchema, objectIdSchema, tableNameSchema } from './common.js';

const companyParams = z.object({ id: objectIdSchema });

export const companyRequiredParameterSchemas = {
  list: { params: companyParams },
  save: {
    params: companyParams.extend({ tableName: tableNameSchema }),
    body: z.object({
      parameterNames: z
        .array(fieldNameSchema)
        .max(100)
        .refine(names => new Set(names).size === names.length, 'parámetros duplicados'),
    }),
  },
};
