import { originTypeMap } from '@/config/origins';
import { SearchInput } from '@/components/searchInput';
import { StatusFilter } from './filters/StatusFilter';
import { OriginFilter } from './filters/OriginFilter';
import { ActionButton } from '@/components/ui/action-button';
import { FunnelPlus, FilterX } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Label } from '@/components/ui/label';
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
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 xl:grid-cols-[minmax(0,1fr)_auto_auto]">
      <div className="flex min-w-0 flex-col gap-1.5">
        <Label htmlFor="data-source-search">{pageDataSources.ariaLabels.search}</Label>
        <SearchInput
          id="data-source-search"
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
      <div className="hidden min-w-0 flex-col gap-1.5 lg:col-span-2 lg:row-start-2 lg:flex xl:col-span-1 xl:col-start-2 xl:row-start-1">
        <Label>{pageDataSources.filterByCategory}</Label>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-[repeat(2,180px)]">
          <div className="min-w-0">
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
          <div className="min-w-0">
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
        </div>
      </div>
      <div className="flex items-center gap-3 xl:col-start-3 xl:row-start-1">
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
    </div>
  );
}
