import { z } from 'zod';
import { COSTA_RICAN_ID_NUMBER_PATTERN } from '@ikxvxn/databi-sharedtypes';
import { objectIdSchema, textSchema } from './common.js';

const businessProfile = z.object({
  name: textSchema(200),
  companyType: z.enum(['fisica', 'juridica']),
  phone: z.string().trim().regex(/^\d{8}$/),
  idNumber: z.string().trim().regex(COSTA_RICAN_ID_NUMBER_PATTERN),
  economicActivity: textSchema(2000),
  geo: z.object({
    provinceId: z.number().int().positive(),
    cantonId: z.number().int().positive(),
    districtId: z.number().int().positive(),
  }),
});

const companyProfile = z.object({
  name: textSchema(200),
  business: businessProfile,
});

export const companySchemas = {
  byId: { params: z.object({ id: objectIdSchema }) },
  byIds: { body: z.object({ ids: z.array(objectIdSchema).min(1).max(100) }) },
  create: { body: companyProfile },
  update: {
    params: z.object({ id: objectIdSchema }),
    body: z.object({ name: textSchema(200) }),
  },
  updateProfile: {
    params: z.object({ id: objectIdSchema }),
    body: companyProfile,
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