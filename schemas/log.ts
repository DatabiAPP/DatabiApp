import { z } from 'zod';
import { LOG_CATEGORIES } from '@ikxvxn/databi-sharedtypes';

const companyId = z.string().min(1).max(100);

export const logSchemas = {
  list: {
    query: z.object({
      companyId,
      category: z.enum(LOG_CATEGORIES).optional(),
      actionCode: z.string().min(1).max(100).optional(),
      search: z.string().trim().max(200).optional(),
      page: z.coerce.number().int().min(1).max(100).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
      from: z.string().datetime().optional(),
      to: z.string().datetime().optional(),
    }),
  },
  detail: {
    params: z.object({ id: z.string().min(1).max(160) }),
    query: z.object({ companyId }),
  },
  changes: {
    params: z.object({ id: z.string().min(1).max(160) }),
    query: z.object({
      companyId,
      page: z.coerce.number().int().min(1).max(100).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }),
  },
  retention: { query: z.object({ companyId }) },
  restorePreview: {
    params: z.object({ id: z.string().min(1).max(160) }),
    query: z.object({ companyId }),
  },
  restore: {
    params: z.object({ id: z.string().min(1).max(160) }),
    body: z.object({
      companyId,
      previewId: z.string().min(1).max(100),
      mode: z.enum(['single', 'allOrNothing', 'partial']),
    }),
  },
  updateRetention: {
    body: z.object({
      companyId,
      detailDays: z.number().int().min(1).max(365),
      eventMonths: z.number().int().min(1).max(24),
      expectedRevision: z.number().int().min(0),
    }),
  },
};
