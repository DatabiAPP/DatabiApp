import { z } from '@/lib/zod';
import { VirtualParameterTypeEnum } from '@ikxvxn/databi-sharedtypes';
import type { getLocaleTexts } from '@/i18n';

type LocaleTexts = ReturnType<typeof getLocaleTexts>;

interface DefaultValueContext {
  parameterType: VirtualParameterTypeEnum | undefined;
  categories?: string[];
  discreteCount?: number;
}

export function buildDefaultValueValidator(locale: LocaleTexts, ctx: DefaultValueContext) {
  const errors = locale.pages.parameters.modal.errors;

  function buildSchema() {
    switch (ctx.parameterType) {
      case VirtualParameterTypeEnum.numeric_continuous:
        return z
          .union([z.string(), z.number()])
          .transform(Number)
          .pipe(z.number({ error: errors.defaultValueNotNumber }).finite());

      case VirtualParameterTypeEnum.numeric_discrete:
        return z
          .union([z.string(), z.number()])
          .transform(Number)
          .pipe(
            z
              .number({ error: errors.defaultValueNotNumber })
              .int(errors.defaultValueNotInteger)
              .min(
                0,
                errors.defaultValueOutOfRange.replace('{{max}}', String(ctx.discreteCount ?? '?'))
              )
              .max(
                ctx.discreteCount ?? Infinity,
                errors.defaultValueOutOfRange.replace('{{max}}', String(ctx.discreteCount ?? '?'))
              )
          );

      case VirtualParameterTypeEnum.category:
        return z
          .string()
          .refine(
            (v) => (ctx.categories ?? []).includes(v),
            errors.defaultValueNotCategory.replace(
              '{{categories}}',
              (ctx.categories ?? []).join(', ')
            )
          );

      case VirtualParameterTypeEnum.text:
        return z.string();

      case VirtualParameterTypeEnum.geolocation:
        return z.never({ message: errors.defaultValueGeolocation });

      default:
        return z.unknown();
    }
  }

  const schema = buildSchema();

  function validate(value: unknown): { success: boolean; error?: string } {
    if (value === undefined || value === null || value === '') {
      return { success: true };
    }

    const result = schema.safeParse(value);
    if (result.success) return { success: true };

    const firstIssue = result.error.issues[0];
    return { success: false, error: firstIssue?.message ?? errors.defaultValueRequired };
  }

  return { validate };
}
