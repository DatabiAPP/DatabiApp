import { z } from 'zod';

export const reportNumberFormatSchema = z.enum(['standard', 'whole', 'accounting', 'whole-accounting']);
export type ReportNumberFormat = z.infer<typeof reportNumberFormatSchema>;

export const reportAmountScaleSchema = z.enum(['units', 'thousands', 'millions']);
export type ReportAmountScale = z.infer<typeof reportAmountScaleSchema>;

export function reportAmountDivisor(scale: ReportAmountScale = 'units'): number {
  return scale === 'millions' ? 1_000_000 : scale === 'thousands' ? 1_000 : 1;
}
