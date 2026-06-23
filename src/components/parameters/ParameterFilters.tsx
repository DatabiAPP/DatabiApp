import { SearchInput } from '@/components/searchInput';
import { ActionButton } from '@/components/ui/action-button';
import { FunnelPlus, FilterX } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { getLocaleTexts } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';

type LocaleTexts = ReturnType<typeof getLocaleTexts>;
type LocaleParameters = LocaleTexts['pages']['parameters'];

interface ParameterFiltersProps {
  filters: Record<string, string>;
  filterOptions: Record<string, string[]>;
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  setFilters: Dispatch<SetStateAction<Record<string, string>>>;
  setCurrentPage: (n: number) => void;
  showFilters: boolean;
  setShowFilters: (v: boolean) => void;
  hasActiveFilters: boolean;
  resetFilters: () => void;
  isDisabled: boolean;
  pageParameters: LocaleParameters;
  clearAriaLabel: string;
  statusAllLabel: string;
}

export function ParameterFilters({
  filters,
  filterOptions,
  searchQuery,
  setSearchQuery,
  setFilters,
  setCurrentPage,
  showFilters,
  setShowFilters,
  hasActiveFilters,
  resetFilters,
  isDisabled,
  pageParameters,
  clearAriaLabel,
  statusAllLabel,
}: ParameterFiltersProps) {
  return (
    <div className="flex flex-row gap-3">
      <div className="flex flex-1 items-center gap-2">
        <SearchInput
          value={searchQuery}
          onChange={(v) => {
            setSearchQuery(v);
            setCurrentPage(1);
          }}
          placeholder={pageParameters.searchPlaceholder}
          ariaLabel={pageParameters.ariaLabels.search}
          clearAriaLabel={clearAriaLabel}
          disabled={isDisabled}
          className="w-full"
        />
      </div>
      <div className="hidden lg:block lg:flex-shrink-0">
        <Select
          value={filters.status || statusAllLabel}
          onValueChange={(value) => {
            setFilters((prev) => ({ ...prev, status: value === statusAllLabel ? '' : value }));
            setCurrentPage(1);
          }}
          disabled={isDisabled}
        >
          <SelectTrigger>
            <SelectValue placeholder={pageParameters.filterByStatus} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={statusAllLabel}>{pageParameters.filterByStatus}</SelectItem>
            {(filterOptions.status ?? []).map((status) => (
              <SelectItem key={status} value={status}>
                {(pageParameters.status as Record<string, string>)[status] ?? status}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ActionButton
        variant="outline"
        color="primary"
        icon={<FunnelPlus />}
        onClick={() => setShowFilters(!showFilters)}
        className="lg:hidden"
        aria-label={showFilters ? 'Ocultar filtros' : 'Mostrar filtros'}
      />

      <Tooltip>
        <TooltipTrigger asChild>
          <ActionButton
            variant="outline"
            color="danger"
            icon={<FilterX />}
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            aria-label={pageParameters.resetFilters}
          />
        </TooltipTrigger>
        <TooltipContent side="top">{pageParameters.resetFilters}</TooltipContent>
      </Tooltip>
    </div>
  );
}
