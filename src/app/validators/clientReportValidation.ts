import { z } from '@/lib/zod';
import { getLocaleTexts } from '@/i18n';

export type ClientReportValidationResult = {
  success: boolean;
  fieldErrors: Record<string, string | null>;
};

export function buildClientReportValidator() {
  const texts = getLocaleTexts().pages.clientReports.validation;
  const schema = z
    .object({
      sourceId: z.string().min(1, texts.sourceRequired),
      reportKey: z.string().min(1, texts.reportRequired),
      startDate: z.string().min(1, texts.startDateRequired),
      endDate: z.string().min(1, texts.endDateRequired),
    })
    .superRefine((value, context) => {
      if (value.startDate > value.endDate) {
        context.addIssue({
          code: 'custom',
          path: [],
          message: texts.dateRangeInvalid,
        });
      }
    });

  return {
    validate(values: {
      sourceId: string;
      reportKey: string;
      startDate: string;
      endDate: string;
    }): ClientReportValidationResult {
      const result = schema.safeParse(values);
      if (result.success) return { success: true, fieldErrors: {} };

      const fieldErrors: Record<string, string | null> = {};
      for (const issue of result.error.issues) {
        const field = issue.path[0];
        if (typeof field === 'string' && !fieldErrors[field]) {
          fieldErrors[field] = issue.message;
        }
      }
      return { success: false, fieldErrors };
    },
  };
}