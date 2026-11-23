import { z } from 'zod';
import { emailSchema, objectIdSchema, textSchema } from './common.js';

const roleKey = z.string().trim().min(1).max(64).regex(/^[a-z][a-z0-9_-]*$/);

export const authorizationSchemas = {
  companyId: { query: z.object({ companyId: objectIdSchema }) },
  assignments: {
    query: z.object({ companyId: objectIdSchema }),
  },
  assignment: {
    body: z.object({
      companyId: objectIdSchema,
      userId: objectIdSchema,
      roleKey,
    }),
  },
  removeAssignment: {
    params: z.object({ userId: objectIdSchema }),
    query: z.object({ companyId: objectIdSchema }),
  },
  users: {
    query: z.object({ search: z.string().trim().max(100).optional() }),
  },
  createUser: {
    body: z.object({
      email: emailSchema,
      name: textSchema(200),
      password: z.string().min(1).max(1000),
    }),
  },
  updatePolicy: {
    body: z.object({
      expectedRevision: z.number().int().positive(),
      grants: z.array(
        z.object({
          roleKey,
          resourceKey: z.string().trim().min(1).max(64),
          actionKey: z.string().trim().min(1).max(64),
        })
      ).max(500),
    }),
  },
  restorePolicy: {
    params: z.object({ revision: z.coerce.number().int().positive() }),
    body: z.object({ expectedRevision: z.number().int().positive() }),
  },
};
