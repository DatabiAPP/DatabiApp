import { SearchInput } from '@/components/searchInput';
import { FilterSelect } from '@/components/filters/FilterSelect';
import { ActionButton } from '@/components/ui/action-button';
import { FunnelPlus, FilterX } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Label } from '@/components/ui/label';
import type { getLocaleTexts } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';

type LocaleTexts = ReturnType<typeof getLocaleTexts>;
type LocaleParameters = LocaleTexts['pages']['parameters'];

interface ParameterFiltersProps {
  filters: Record<string, string>;
  filterOptions: Record<string, string[]>;
  tableOptionLabels?: Record<string, string>;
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
}

export function ParameterFilters({
  filters,
  filterOptions,
  tableOptionLabels,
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
}: ParameterFiltersProps) {
  return (
    <div className="flex flex-row items-end gap-3">
      <div className="flex flex-1 flex-col gap-1.5">
        <Label>{pageParameters.ariaLabels.search}</Label>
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
      <div className="hidden flex-col gap-1.5 lg:flex lg:flex-shrink-0">
        <Label>{pageParameters.filterByCategory}</Label>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
          <div className="w-[180px] min-w-0 flex-shrink-0">
            <FilterSelect
              value={filters.externalDbName || ''}
              options={filterOptions.externalDbName ?? []}
              onChange={(value) => {
                setFilters((prev) => ({ ...prev, externalDbName: value }));
                setCurrentPage(1);
              }}
              label={pageParameters.filterBySource}
              allLabel={pageParameters.allSourceNames}
              disabled={isDisabled}
            />
          </div>
          <div className="w-[180px] min-w-0 flex-shrink-0">
            <FilterSelect
              value={filters.tableName || ''}
              options={filterOptions.tableName ?? []}
              onChange={(value) => {
                setFilters((prev) => ({ ...prev, tableName: value }));
                setCurrentPage(1);
              }}
              label={pageParameters.filterByTable}
              allLabel={pageParameters.allTables}
              optionLabels={tableOptionLabels}
              disabled={isDisabled}
            />
          </div>
          <div className="w-[180px] min-w-0 flex-shrink-0">
            <FilterSelect
              value={filters.status || ''}
              options={filterOptions.status ?? []}
              onChange={(value) => {
                setFilters((prev) => ({ ...prev, status: value }));
                setCurrentPage(1);
              }}
              label={pageParameters.filterByStatus}
              allLabel={pageParameters.allStatuses}
              optionLabels={pageParameters.status}
              disabled={isDisabled}
            />
          </div>
        </div>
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
