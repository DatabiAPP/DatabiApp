import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { getLocaleTexts } from '@/i18n';
import type { Dispatch, SetStateAction } from 'react';

type LocaleParameters = ReturnType<typeof getLocaleTexts>['pages']['parameters'];

interface ParameterMobileFiltersProps {
  filters: Record<string, string>;
  filterOptions: Record<string, string[]>;
  setFilters: Dispatch<SetStateAction<Record<string, string>>>;
  setCurrentPage: (n: number) => void;
  isDisabled: boolean;
  pageParameters: LocaleParameters;
  statusAllLabel: string;
}

export function ParameterMobileFilters({
  filters,
  filterOptions,
  setFilters,
  setCurrentPage,
  isDisabled,
  pageParameters,
  statusAllLabel,
}: ParameterMobileFiltersProps) {
  return (
    <div className="flex flex-col w-full gap-3">
      <Select
        value={filters.status || statusAllLabel}
        onValueChange={(value) => {
          setFilters((prev) => ({ ...prev, status: value === statusAllLabel ? '' : value }));
          setCurrentPage(1);
        }}
        disabled={isDisabled}
      >
        <SelectTrigger className="w-full">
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
  );
}
