import { useSelector } from 'react-redux';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';
import { SearchBar } from './filters/SearchBar';
import { StatusFilter } from './filters/StatusFilter';
import { OriginFilter } from './filters/OriginFilter';
import { Button } from '@/components/ui/button';
import { FunnelPlus, FilterX } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface DataSourceFiltersProps {
  filters: any;
  filterOptions: any;
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  setFilters: (cb: any) => void;
  setCurrentPage: (n: number) => void;
  showFilters: boolean;
  setShowFilters: (v: boolean) => void;
  hasActiveFilters: boolean;
  resetFilters: () => void;
  isDisabled: boolean;
  pageDataSources: any;
  common: any;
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
  common,
}: DataSourceFiltersProps) {
  const originTypeMap = useSelector(selectOriginTypeMap);

  return (
    <div className="flex flex-row gap-3">
      <div className="flex flex-1 items-center gap-2">
        <SearchBar
          value={searchQuery}
          onChange={(v) => {
            setSearchQuery(v);
            setCurrentPage(1);
          }}
          placeholder={pageDataSources.searchPlaceholder}
          ariaLabel={pageDataSources.ariaLabels.search}
          disabled={isDisabled}
        />
      </div>
      <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
        <StatusFilter
          value={filters.status || ''}
          options={filterOptions.status}
          onChange={(value) => {
            setFilters((prev: any) => ({ ...prev, status: value }));
            setCurrentPage(1);
          }}
          disabled={isDisabled}
          placeholder={pageDataSources.filterByStatus}
          statusLabels={pageDataSources.status}
        />
      </div>
      <div className="hidden lg:block lg:w-[180px] lg:flex-shrink-0">
        <OriginFilter
          value={filters.typeOfOrigin || ''}
          options={originTypeMap}
          onChange={(value) => {
            setFilters((prev: any) => ({ ...prev, typeOfOrigin: value }));
            setCurrentPage(1);
          }}
          disabled={isDisabled}
          placeholder={pageDataSources.filterBySource}
          allLabel={pageDataSources.allSources}
        />
      </div>
      <Button
        variant="outline"
        size="sm"
        className={`lg:hidden btn-filter-base ${showFilters ? 'btn-active' : 'btn-inactive'}`}
        onClick={() => setShowFilters(!showFilters)}
        aria-label={showFilters ? pageDataSources.hideFilters : pageDataSources.showFilters}
      >
        <FunnelPlus className="icon-sm" />
      </Button>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="destructive"
            size="sm"
            className={`btn-filter-base${hasActiveFilters ? ' btn-danger' : ' btn-disabled'}`}
            onClick={resetFilters}
            disabled={!hasActiveFilters}
            aria-label={pageDataSources.resetFilters}
          >
            <FilterX className="icon-sm" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top">{pageDataSources.resetFilters}</TooltipContent>
      </Tooltip>
    </div>
  );
}
