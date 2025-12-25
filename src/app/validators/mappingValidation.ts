import { z } from 'zod';
import type { TableMapping } from '@/store/externalTablesMappingStore/mappingsReducer';
import { getLocaleTexts } from '@/i18n';

export type MappingValidationResult = { message: string; indices?: number[] } | null;

// Validate mappings for a single table using Zod. Issues that point to a specific row will
// have a path starting with the row index, so we can collect all indices to mark per-row errors.
export function validateTableMappings(
  mappings: TableMapping[] | undefined
): MappingValidationResult {
  const locale = getLocaleTexts();
  const texts = locale.pages?.dataSources?.modal?.mappingErrors;

  const arr = mappings || [];

  const itemSchema = z.object({
    enabled: z.boolean().optional(),
    alias: z.any().optional(),
  });

  const schema = z.array(itemSchema).superRefine((list, ctx) => {
    if (list.length === 0) {
      ctx.addIssue({ code: 'custom' as const, message: texts?.atLeastOne, path: [] });
      return;
    }

    const allDisabled = list.every((m) => m.enabled === false);
    if (allDisabled) {
      ctx.addIssue({ code: 'custom' as const, message: texts?.atLeastOneEnabled, path: [] });
      return;
    }

    // Empty alias: add an issue at the item alias path so Zod records the index
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.enabled === false) continue;
      const a = (item.alias ?? '').toString().trim();
      if (!a) {
        ctx.addIssue({
          code: 'custom' as const,
          message: texts?.emptyAlias,
          path: [i, 'alias'],
        });
      }
    }

    // Duplicate aliases: collect and add issues for each duplicate index
    const aliasMap = new Map<string, number[]>();
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (item.enabled === false) continue;
      const a = (item.alias ?? '').toString().trim().toLowerCase();
      if (!a) continue;
      const existing = aliasMap.get(a) || [];
      existing.push(i);
      aliasMap.set(a, existing);
    }
    for (const [, indices] of aliasMap) {
      if (indices.length > 1) {
        for (const idx of indices) {
          ctx.addIssue({
            code: 'custom' as const,
            message: texts?.duplicateAlias ?? 'Duplicate alias found',
            path: [idx, 'alias'],
          });
        }
      }
    }
  });

  const result = schema.safeParse(arr);
  if (result.success) return null;

  // Gather indices from issues that point to a specific row
  const issues = result.error.issues;
  const indicesSet = new Set<number>();
  for (const issue of issues) {
    if (issue.path && issue.path.length > 0 && typeof issue.path[0] === 'number') {
      indicesSet.add(issue.path[0] as number);
    }
  }

  const indices = Array.from(indicesSet.values()).sort((a, b) => a - b);
  const message = issues[0]?.message ?? null;
  return message ? { message, indices: indices.length ? indices : undefined } : null;
}

// Convenience: returns true if any of the selected tables has validation errors.
export function anyTableHasErrors(
  selectedTables: string[] | undefined,
  getFieldMappings: (table: string) => TableMapping[]
): boolean {
  if (!selectedTables || selectedTables.length === 0) return true;
  for (const tableKey of selectedTables) {
    const err = validateTableMappings(getFieldMappings(tableKey) || []);
    if (err) return true;
  }
  return false;
}
