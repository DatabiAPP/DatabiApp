import { useMemo } from 'react';
import { FilterConfig } from './useFilters';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useFilterOptions<T extends Record<string, any>>(
  data: T[],
  filterConfigs: FilterConfig<T>[]
): Record<string, string[]> {
  return useMemo(() => {
    const options: Record<string, string[]> = {};
    filterConfigs.forEach(({ attribute }) => {
      options[String(attribute)] = Array.from(
        new Set(data.map((item) => String(item[attribute as keyof T])))
      );
    });
    return options;
  }, [data, filterConfigs]);
}
