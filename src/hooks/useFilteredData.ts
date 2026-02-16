import { useMemo, useCallback } from 'react';
import { useFilters, type FilterConfig } from './useFilters';
import { useDebouncedSearch } from './useDebouncedSearch';
import { usePagination } from './usePagination';
import { useFilterOptions } from './useFilterOptions';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useFilteredData<T extends Record<string, any>>(
  data: T[],
  filterConfigs: FilterConfig<T>[],
  initialFilters?: Record<string, string>,
  initialSearch?: string,
  itemsPerPage: number = 5
) {
  const {
    filters,
    setFilters,
    resetFilters: resetFiltersOnly,
  } = useFilters(filterConfigs, initialFilters);
  const { searchQuery, setSearchQuery, debouncedSearch, resetSearch } = useDebouncedSearch(
    initialSearch || '',
    300
  );
  const filterOptions = useFilterOptions(data, filterConfigs);

  // Filtrado y búsqueda
  const filteredData = useMemo(() => {
    let result = data;
    // Filtros
    Object.entries(filters).forEach(([attr, value]) => {
      if (value) {
        result = result.filter((item) => String(item[attr]) === String(value));
      }
    });
    // Búsqueda
    if (debouncedSearch) {
      result = result.filter((item) => {
        return Object.values(item).some(
          (val) =>
            typeof val === 'string' && val.toLowerCase().includes(debouncedSearch.toLowerCase())
        );
      });
    }
    return result;
  }, [data, filters, debouncedSearch]);

  // Paginación
  const { currentPage, setCurrentPage, totalPages, pageSlice, resetPage } = usePagination(
    filteredData.length,
    itemsPerPage
  );

  const currentItems = filteredData.slice(pageSlice.start, pageSlice.end);
  const totalItems = filteredData.length;

  // Reset compuesto
  const resetFilters = useCallback(() => {
    resetFiltersOnly();
    resetSearch();
    resetPage();
  }, [resetFiltersOnly, resetSearch, resetPage]);

  return {
    filters,
    setFilters,
    filterOptions,
    searchQuery,
    setSearchQuery,
    currentPage,
    setCurrentPage,
    filteredData,
    currentItems,
    totalItems,
    totalPages,
    resetFilters,
  };
}
