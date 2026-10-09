import { z } from 'zod';

const numericId = z
  .string()
  .regex(/^\d{1,10}$/, 'debe ser un número entero')
  .transform(Number);

export const geoSchemas = {
  provincia: { params: z.object({ idProvincia: numericId }) },
  canton: { params: z.object({ idCanton: numericId }) },
  distrito: { params: z.object({ idDistrito: numericId }) },
  codigoPostal: { params: z.object({ codigoPostal: numericId }) },
  sync: { query: z.object({ force: z.enum(['true', 'false']).optional() }) },
};