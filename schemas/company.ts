import { z } from 'zod';
import { objectIdSchema, textSchema } from './common.js';

export const companySchemas = {
  byId: { params: z.object({ id: objectIdSchema }) },
  byIds: { body: z.object({ ids: z.array(objectIdSchema).min(1).max(100) }) },
  create: { body: z.object({ name: textSchema(200) }) },
  update: {
    params: z.object({ id: objectIdSchema }),
    body: z.object({ name: textSchema(200) }),
  },
  byCompanyId: { params: z.object({ companyId: objectIdSchema }) },
  addBusiness: {
    params: z.object({ companyId: objectIdSchema }),
    body: z.object({ name: textSchema(200) }),
  },
  removeBusiness: {
    params: z.object({ companyId: objectIdSchema, businessId: objectIdSchema }),
  },
};