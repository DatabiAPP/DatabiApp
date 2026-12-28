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
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 xl:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="parameter-search">{pageParameters.ariaLabels.search}</Label>
        <SearchInput
          id="parameter-search"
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
      <div className="hidden min-w-0 lg:col-span-2 lg:row-start-2 lg:grid lg:grid-cols-3 lg:gap-3 xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:grid-cols-[repeat(3,180px)]">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="parameter-filter-source">{pageParameters.filterBySource}</Label>
          <FilterSelect
            id="parameter-filter-source"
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
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="parameter-filter-table">{pageParameters.filterByTable}</Label>
          <FilterSelect
            id="parameter-filter-table"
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
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="parameter-filter-status">{pageParameters.filterByStatus}</Label>
          <FilterSelect
            id="parameter-filter-status"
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

      <div className="flex items-center gap-3 xl:col-start-3 xl:row-start-1">
        <ActionButton
          variant="outline"
          color="primary"
          icon={<FunnelPlus />}
          onClick={() => setShowFilters(!showFilters)}
          className="lg:hidden"
          aria-label={showFilters ? pageParameters.hideFilters : pageParameters.showFilters}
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
    </div>
  );
}
