import { StatusFilter } from './filters/StatusFilter';
import { useSelector } from 'react-redux';
import { selectOriginTypeMap } from '@/store/dataSourceSlice';
import { OriginFilter } from './filters/OriginFilter';

interface DataSourceMobileFiltersProps {
  filters: any;
  filterOptions: any;
  setFilters: (cb: any) => void;
  setCurrentPage: (n: number) => void;
  isDisabled: boolean;
  pageDataSources: any;
}

export function DataSourceMobileFilters({
  filters,
  filterOptions,
  setFilters,
  setCurrentPage,
  isDisabled,
  pageDataSources,
}: DataSourceMobileFiltersProps) {
  const originTypeMap = useSelector(selectOriginTypeMap);
  return (
    <div className="flex flex-col gap-3">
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
  );
}
