import { useState, useEffect, useCallback } from 'react';

export function usePagination(totalItems: number, itemsPerPage: number) {
  const [currentPage, setCurrentPage] = useState(1);

  // Evitar división por cero: tratar itemsPerPage <= 0 como "mostrar todo"
  const itemsPerPageEffective = itemsPerPage > 0 ? itemsPerPage : totalItems || 1;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPageEffective));

  // Calcular índices de slice
  const start = (currentPage - 1) * itemsPerPageEffective;
  const end = currentPage * itemsPerPageEffective;
  const pageSlice = { start, end };

  // Ajustar currentPage si queda fuera de rango
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    } else if (currentPage < 1) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const resetPage = useCallback(() => {
    setCurrentPage(1);
  }, []);

  return {
    currentPage,
    setCurrentPage,
    totalPages,
    pageSlice,
    resetPage,
  };
}
