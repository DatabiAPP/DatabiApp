import { z } from 'zod';

export const reportNumberFormatSchema = z.enum(['standard', 'whole', 'accounting']);
export type ReportNumberFormat = z.infer<typeof reportNumberFormatSchema>;
