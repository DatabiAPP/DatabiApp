import type { TableMapping } from '@/store/mappingsReducer';
import { getLocaleTexts } from '@/i18n';

// Validate mappings for a single table. Returns null when valid, or a localized error message string when invalid.
export function validateTableMappings(mappings: TableMapping[] | undefined): string | null {
  const locale = getLocaleTexts();
  const texts = locale.pages?.dataSources?.modal?.mappingErrors;

  const arr = mappings || [];
  if (arr.length === 0)
    return texts?.atLeastOne ?? 'Debe configurar al menos un campo para esta tabla';

  const allDisabled = arr.every((m) => m.enabled === false);
  if (allDisabled)
    return texts?.atLeastOneEnabled ?? 'Debe activar al menos un campo en la tabla seleccionada.';

  const hasEmptyAlias = arr.some((m) => !m.alias || m.alias.toString().trim() === '');
  if (hasEmptyAlias) return texts?.emptyAlias ?? 'Hay alias vacíos. Complete todos los alias.';

  const aliases = arr.map((m) => (m.alias || '').toString().trim().toLowerCase());
  const seen = new Set<string>();
  for (const a of aliases) {
    if (seen.has(a))
      return texts?.duplicateAlias ?? 'Existen alias duplicados en esta tabla. Use alias únicos.';
    seen.add(a);
  }

  return null;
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
