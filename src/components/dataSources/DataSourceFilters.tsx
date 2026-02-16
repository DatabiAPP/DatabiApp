import { originTypeMap } from '@/config/origins';
import { SearchInput } from '@/components/searchInput';
import { StatusFilter } from './filters/StatusFilter';
import { OriginFilter } from './filters/OriginFilter';
import { ActionButton } from '@/components/ui/action-button';
import { FunnelPlus, FilterX } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { getLocaleTexts } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';

type LocaleTexts = ReturnType<typeof getLocaleTexts>;
type LocaleDataSources = LocaleTexts['pages']['dataSources'];

interface DataSourceFiltersProps {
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
  pageDataSources: LocaleDataSources;
  clearAriaLabel: string;
}

export function DataSourceFilters({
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
  pageDataSources,
  clearAriaLabel,
}: DataSourceFiltersProps) {
  return (
    <div className="flex flex-row gap-3">
      <div className="flex flex-1 items-center gap-2">
        <SearchInput
          value={searchQuery}
          onChange={(v) => {
            setSearchQuery(v);
            setCurrentPage(1);
          }}
          placeholder={pageDataSources.searchPlaceholder}
          ariaLabel={pageDataSources.ariaLabels.search}
          clearAriaLabel={clearAriaLabel}
          disabled={isDisabled}
          className="w-full"
        />
      </div>
      <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
        <StatusFilter
          value={filters.status || ''}
          options={filterOptions.status}
          onChange={(value) => {
            setFilters((prev) => ({ ...prev, status: value }));
            setCurrentPage(1);
          }}
          disabled={isDisabled}
          placeholder={pageDataSources.filterByStatus}
          statusLabels={pageDataSources.status}
        />
      </div>
      <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
        <OriginFilter
          value={filters.typeOfOrigin ? Number(filters.typeOfOrigin) : undefined}
          options={originTypeMap}
          onChange={(value) => {
            setFilters((prev) => ({
              ...prev,
              typeOfOrigin: value !== undefined ? String(value) : '',
            }));
            setCurrentPage(1);
          }}
          disabled={isDisabled}
          placeholder={pageDataSources.filterBySource}
          allLabel={pageDataSources.allSources}
        />
      </div>
      <ActionButton
        variant="outline"
        color="primary"
        icon={<FunnelPlus />}
        onClick={() => setShowFilters(!showFilters)}
        className="lg:hidden"
        aria-label={showFilters ? pageDataSources.hideFilters : pageDataSources.showFilters}
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <ActionButton
            variant="outline"
            color="danger"
            icon={<FilterX />}
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            aria-label={pageDataSources.resetFilters}
          />
        </TooltipTrigger>
        <TooltipContent side="top">{pageDataSources.resetFilters}</TooltipContent>
      </Tooltip>
    </div>
  );
}
