import { FilterSelect } from '@/components/filters/FilterSelect';
import type { getLocaleTexts } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';
import { Label } from '@/components/ui/label';

type LocaleParameters = ReturnType<typeof getLocaleTexts>['pages']['parameters'];

interface ParameterMobileFiltersProps {
  filters: Record<string, string>;
  filterOptions: Record<string, string[]>;
  tableOptionLabels?: Record<string, string>;
  setFilters: Dispatch<SetStateAction<Record<string, string>>>;
  setCurrentPage: (n: number) => void;
  isDisabled: boolean;
  pageParameters: LocaleParameters;
}

export function ParameterMobileFilters({
  filters,
  filterOptions,
  tableOptionLabels,
  setFilters,
  setCurrentPage,
  isDisabled,
  pageParameters,
}: ParameterMobileFiltersProps) {
  return (
    <div className="flex flex-col w-full gap-3">
      <Label>{pageParameters.filterByCategory}</Label>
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
  );
}
