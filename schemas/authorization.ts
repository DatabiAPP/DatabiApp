import { z } from 'zod';
import { MAX_PAGE_SIZE } from '@ikxvxn/databi-sharedtypes';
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
  assignUsers: {
    body: z.object({
      companyId: objectIdSchema,
      userIds: z.array(objectIdSchema).min(1).max(MAX_PAGE_SIZE),
      roleKey,
    }),
  },
  removeAssignment: {
    params: z.object({ userId: objectIdSchema }),
    query: z.object({ companyId: objectIdSchema }),
  },
  users: {
    query: z.object({
      search: z.string().trim().max(100).optional(),
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).optional(),
    }),
  },
  createUser: {
    body: z.object({
      email: emailSchema,
      name: textSchema(200),
      password: z.string().min(1).max(1000),
    }),
  },
  createCompanyUser: {
    body: z.object({
      companyId: objectIdSchema,
      email: emailSchema,
      name: textSchema(200),
      roleKey,
    }),
  },
  managedUser: {
    params: z.object({ userId: objectIdSchema }),
  },
  updatePolicy: {
    body: z.object({
      companyId: objectIdSchema,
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
    body: z.object({ companyId: objectIdSchema, expectedRevision: z.number().int().positive() }),
  },
};
