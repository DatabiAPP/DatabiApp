import { useState, useMemo, useEffect } from 'react';

interface FilterConfig<T> {
  attribute: keyof T;
  allLabel: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useFilteredData<T extends Record<string, any>>(
  data: T[],
  filterConfigs: FilterConfig<T>[],
  initialFilters?: Record<string, string>,
  initialSearch?: string,
  itemsPerPage: number = 5
) {
  // Estado de filtros y búsqueda
  const [filters, setFilters] = useState<Record<string, string>>(initialFilters || {});
  const [searchQuery, setSearchQuery] = useState(initialSearch || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery);

  // Debounce para searchQuery
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);
  const [currentPage, setCurrentPage] = useState(1);

  // Opciones únicas para cada filtro
  const filterOptions = useMemo(() => {
    const options: Record<string, string[]> = {};
    filterConfigs.forEach(({ attribute }) => {
      options[String(attribute)] = Array.from(
        new Set(data.map((item) => String(item[attribute as keyof T])))
      );
    });
    return options;
  }, [data, filterConfigs]);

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
  const totalItems = filteredData.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const currentItems = filteredData.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Reset
  function resetFilters() {
    setFilters(Object.fromEntries(filterConfigs.map(({ attribute }) => [String(attribute), ''])));
    setSearchQuery('');
    setCurrentPage(1);
  }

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
