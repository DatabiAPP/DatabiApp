import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationPrevious,
  PaginationNext,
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
  return (
    <div className="flex items-center justify-center gap-3">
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

          {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
            <PaginationItem key={page}>
              <PaginationLink
                href="#"
                onClick={(e) => {
                  e.preventDefault();
                  if (!disabled) onPageChange(page);
                }}
                isActive={currentPage === page}
                aria-label={`${goToPageText} ${page}`}
                aria-current={currentPage === page ? 'page' : undefined}
                aria-disabled={disabled}
              >
                {page}
              </PaginationLink>
            </PaginationItem>
          ))}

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
