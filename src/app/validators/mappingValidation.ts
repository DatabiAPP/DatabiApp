import { z } from 'zod';
import type { TableMapping } from '@/store/externalTablesMappingStore/mappingsReducer';
import { getLocaleTexts } from '@/i18n';

// Validate mappings for a single table. Returns null when valid, or a localized error message string when invalid.
// This implementation uses Zod but emits a single GLOBAL message (path = []) for the first encountered problem.
export function validateTableMappings(mappings: TableMapping[] | undefined): string | null {
  const locale = getLocaleTexts();
  const texts = locale.pages?.dataSources?.modal?.mappingErrors;

  const arr = mappings || [];

  const itemSchema = z.object({
    enabled: z.boolean().optional(),
    alias: z.any().optional(),
  });

  const schema = z.array(itemSchema).superRefine((list, ctx) => {
    if (list.length === 0) {
      ctx.addIssue({
        code: 'custom' as const,
        message: texts?.atLeastOne,
        path: [],
      });
      return;
    }

    const allDisabled = list.every((m) => m.enabled === false);
    if (allDisabled) {
      ctx.addIssue({
        code: 'custom' as const,
        message: texts?.atLeastOneEnabled,
        path: [],
      });
      return;
    }

    // Check for empty alias among ACTIVE mappings (global message)
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.enabled === false) continue; // skip disabled fields
      const a = (item.alias ?? '').toString().trim();
      if (!a) {
        ctx.addIssue({
          code: 'custom' as const,
          message: texts?.emptyAlias,
          path: [],
        });
        return;
      }
    }

    // Check for duplicate aliases only among ACTIVE mappings (global message)
    const seen = new Set<string>();
    for (const item of list) {
      if (item.enabled === false) continue; // ignore disabled
      const a = (item.alias ?? '').toString().trim().toLowerCase();
      if (!a) continue; // already handled empty alias above, but guard anyway
      if (seen.has(a)) {
        ctx.addIssue({
          code: 'custom' as const,
          message: texts?.duplicateAlias ?? 'Duplicate alias found',
          path: [],
        });
        return;
      }
      seen.add(a);
    }
  });

  const result = schema.safeParse(arr);
  if (result.success) return null;

  return result.error.issues[0]?.message ?? null;
}

// Convenience: returns true if any of the selected tables has validation errors.
export function anyTableHasErrors(
  selectedTables: string[] | undefined,
  getFieldMappings: (table: string) => TableMapping[]
): boolean {
  if (!selectedTables || selectedTables.length === 0) return true;
  for (const tableKey of selectedTables) {
    const err = validateTableMappings(getFieldMappings(tableKey) || []);
    console.log('Table', tableKey, 'has error:', err);
    if (err) return true;
  }
  return false;
}
