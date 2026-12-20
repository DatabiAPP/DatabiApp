import { z } from 'zod';
import { currency } from './company.js';
import { objectIdSchema } from './common.js';

export const sourceHomeCurrencySchemas = {
  get: { params: z.object({ id: objectIdSchema }) },
  save: {
    params: z.object({ id: objectIdSchema }),
    body: z.strictObject({
      currency,
      revision: z.number().int().nonnegative().safe(),
      confirmMismatch: z.boolean().optional(),
    }),
  },
};
