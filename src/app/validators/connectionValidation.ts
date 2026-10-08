import { z } from '@/lib/zod';
import type { getLocaleTexts } from '@/i18n';

type LocaleTexts = ReturnType<typeof getLocaleTexts>;

export function buildConnectionValidator(locale: LocaleTexts) {
  const ui = locale.pages.dataSources.modal.ui;

  const schema = z
    .object({
      provider: z.number().optional(),
      url: z
        .string()
        .min(1, { message: ui.urlRequired })
        .refine((v) => /^https?:\/\//i.test(v), { message: ui.urlInvalid }),
      name: z.string().min(1, { message: ui.dataSourceNameRequired }),
    })
    .superRefine((val, ctx) => {
      if (val.provider == null) {
        ctx.addIssue({
          code: 'custom' as const,
          message: ui.selectProviderError,
          path: ['provider'],
        });
      }
    });

  function validate(values: { provider?: number; url?: string; name?: string }) {
    const result = schema.safeParse(values);
    if (result.success) return { success: true, fieldErrors: {} as Record<string, string | null> };

    const fieldErrors: Record<string, string | null> = {};
    for (const issue of result.error.issues) {
      const p = issue.path[0] as string | undefined;
      if (p) fieldErrors[p] = issue.message;
    }

    return { success: false, fieldErrors };
  }

  return { schema, validate } as const;
}
