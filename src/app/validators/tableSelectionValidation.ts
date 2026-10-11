import { z } from '@/lib/zod';
import { getLocaleTexts } from '@/i18n';

export type TableSelectionValidationResult = { message: string } | null;

/**
 * Validates that at least one table is selected using Zod.
 * Returns a validation result with message if invalid, or null if valid.
 */
export function validateTableSelection(
  selectedTables: string[],
  hasTables: boolean
): TableSelectionValidationResult {
  const locale = getLocaleTexts();
  const texts = locale.pages?.dataSources?.modal?.tableSelectionErrors;

  const schema = z.array(z.string()).refine((arr) => arr.length > 0, {
    message: texts?.atLeastOne ?? 'At least one table must be selected',
  });

  // Only validate if there are tables available to select
  if (!hasTables) return null;

  const result = schema.safeParse(selectedTables);
  if (result.success) return null;

  const message = result.error.issues[0]?.message ?? null;
  return message ? { message } : null;
}
