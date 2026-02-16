import { useState, useCallback } from 'react';

export interface FilterConfig<T> {
  attribute: keyof T;
  allLabel: string;
}

export function useFilters<T>(
  filterConfigs: FilterConfig<T>[],
  initialFilters?: Record<string, string>
) {
  const [filters, setFilters] = useState<Record<string, string>>(initialFilters || {});

  const resetFilters = useCallback(() => {
    setFilters(Object.fromEntries(filterConfigs.map(({ attribute }) => [String(attribute), ''])));
  }, [filterConfigs]);

  return {
    filters,
    setFilters,
    resetFilters,
  };
}
