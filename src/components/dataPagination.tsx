import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
  PaginationEllipsis,
} from '@/components/ui/pagination';

interface DataPaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  ariaLabel: string;
  previousText: string;
  nextText: string;
  goToPageText: string;
  disabled?: boolean;
}

/**
 * Calcula qué números de página mostrar con ellipsis.
 * Siempre muestra: primera, última, y un rango alrededor de la página actual.
 * Ejemplo con current=5, total=20: [1, '...', 4, 5, 6, '...', 20]
 */
function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: (number | 'ellipsis')[] = [];
  const siblings = 1; // páginas a cada lado de la actual

  const rangeStart = Math.max(2, current - siblings);
  const rangeEnd = Math.min(total - 1, current + siblings);

  // Siempre primera página
  pages.push(1);

  // Ellipsis izquierdo si el rango no empieza en 2
  if (rangeStart > 2) {
    pages.push('ellipsis');
  }

  // Rango central
  for (let i = rangeStart; i <= rangeEnd; i++) {
    pages.push(i);
  }

  // Ellipsis derecho si el rango no termina en total-1
  if (rangeEnd < total - 1) {
    pages.push('ellipsis');
  }

  // Siempre última página
  pages.push(total);

  return pages;
}

export function DataPagination({
  currentPage,
  totalPages,
  onPageChange,
  ariaLabel,
  previousText,
  nextText,
  goToPageText,
  disabled = false,
}: DataPaginationProps) {
  const pageNumbers = getPageNumbers(currentPage, totalPages);

  return (
    <div className="my-4 flex items-center justify-center gap-3" data-print-hidden="true">
      <Pagination aria-label={ariaLabel} className="mx-0">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (currentPage > 1 && !disabled) onPageChange(currentPage - 1);
              }}
              aria-disabled={currentPage <= 1 || totalPages === 0 || disabled}
              aria-label={previousText}
            >
              {previousText}
            </PaginationPrevious>
          </PaginationItem>

          {pageNumbers.map((item, idx) =>
            item === 'ellipsis' ? (
              <PaginationItem key={`ellipsis-${idx}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={item}>
                <PaginationLink
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    if (!disabled) onPageChange(item);
                  }}
                  isActive={currentPage === item}
                  aria-label={`${goToPageText} ${item}`}
                  aria-current={currentPage === item ? 'page' : undefined}
                  aria-disabled={disabled}
                >
                  {item}
                </PaginationLink>
              </PaginationItem>
            )
          )}

          <PaginationItem>
            <PaginationNext
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (currentPage < totalPages && !disabled) onPageChange(currentPage + 1);
              }}
              aria-disabled={currentPage >= totalPages || totalPages === 0 || disabled}
              aria-label={nextText}
            >
              {nextText}
            </PaginationNext>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
