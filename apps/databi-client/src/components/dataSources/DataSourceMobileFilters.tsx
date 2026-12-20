import { StatusFilter } from './filters/StatusFilter';
import { originTypeMap } from '@/config/origins';
import { OriginFilter } from './filters/OriginFilter';
import type { getLocaleTexts } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';
import { Label } from '@/components/ui/label';

type LocaleDataSources = ReturnType<typeof getLocaleTexts>['pages']['dataSources'];

interface DataSourceMobileFiltersProps {
  filters: Record<string, string>;
  filterOptions: Record<string, string[]>;
  setFilters: Dispatch<SetStateAction<Record<string, string>>>;
  setCurrentPage: (n: number) => void;
  isDisabled: boolean;
  pageDataSources: LocaleDataSources;
}

export function DataSourceMobileFilters({
  filters,
  filterOptions,
  setFilters,
  setCurrentPage,
  isDisabled,
  pageDataSources,
}: DataSourceMobileFiltersProps) {
  return (
    <div className="flex flex-col gap-3">
      <Label>{pageDataSources.filterByCategory}</Label>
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
        allLabel={pageDataSources.allStatuses}
      />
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
  );
}
