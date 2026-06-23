import { z } from 'zod';
import type { VirtualParam } from '@ikxvxn/databi-sharedtypes';
import type { getLocaleTexts } from '@/i18n';

type LocaleTexts = ReturnType<typeof getLocaleTexts>;

interface DuplicateNameContext {
  isEditMode: boolean;
  dataSourceId?: string;
  tableName?: string;
  parameterName: string;
  allParameters: VirtualParam[];
  currentParameterId?: string;
}

export function buildDuplicateNameValidator(locale: LocaleTexts) {
  const errors = locale.pages.parameters.modal.errors;

  function validate(ctx: DuplicateNameContext): { success: boolean; error?: string } {
    // Solo validar en modo Create
    if (ctx.isEditMode) {
      return { success: true };
    }

    // Necesitan estar definidos para validar
    if (!ctx.dataSourceId || !ctx.tableName) {
      return { success: true };
    }

    const schema = z.string().refine(
      (name) => {
        const duplicateParam = ctx.allParameters.find(
          (p) =>
            p.externalDbId === ctx.dataSourceId &&
            p.tableName === ctx.tableName &&
            p.name.toLowerCase() === name.trim().toLowerCase()
        );
        return !duplicateParam;
      },
      { message: errors.duplicateParameterName ?? 'Ya existe un parámetro con este nombre' }
    );

    const result = schema.safeParse(ctx.parameterName);
    if (result.success) return { success: true };

    const firstError = result.error.issues[0];
    return { success: false, error: firstError?.message ?? errors.duplicateParameterName };
  }

  return { validate };
}
