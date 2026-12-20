import { useState, useEffect, useCallback } from 'react';
import { TIMING } from '@/config/timing';

export function useDebouncedSearch(
  initialValue: string = '',
  delay: number = TIMING.SEARCH_DEBOUNCE_MS
) {
  const [searchQuery, setSearchQuery] = useState(initialValue);
  const [debouncedSearch, setDebouncedSearch] = useState(searchQuery);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, delay);
    return () => clearTimeout(handler);
  }, [searchQuery, delay]);

  const resetSearch = useCallback(() => {
    setSearchQuery('');
    setDebouncedSearch('');
  }, []);

  return {
    searchQuery,
    setSearchQuery,
    debouncedSearch,
    resetSearch,
  };
}
