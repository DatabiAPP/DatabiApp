'use client';

import { useState } from 'react';
import { ListChecks, ListX, SearchX } from 'lucide-react';
import { SearchInput } from '@/components/searchInput';
import { TableState } from '@/components/tableState';
import { ActionButton } from '@/components/ui/action-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export type SelectionOption = { value: string; label: string };

export interface ColumnSelectionChecklistProps {
  options: SelectionOption[];
  selectedValues: string[];
  onSelectionChange: (values: string[]) => void;
  selectAllLabel: string;
  clearLabel: string;
  ariaLabel: string;
  loadingLabel?: string;
  disabled?: boolean;
  minimumSelectionCount?: number;
  maxColumns: 3 | 5;
  loading?: boolean;
  searchLabel: string;
  searchPlaceholder: string;
  noSearchResultsLabel: string;
  clearSearchLabel: string;
}

const normalizeSearch = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

const getChecklistColumns = (maxColumns: 3 | 5) =>
  maxColumns === 3
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5';

function SelectionChecklistSkeleton({
  label,
  maxColumns,
}: {
  label: string;
  maxColumns: 3 | 5;
}) {
  const columnClasses = getChecklistColumns(maxColumns);
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={`grid max-h-52 ${columnClasses} gap-1 overflow-hidden`}
    >
      {Array.from({ length: 8 }, (_, index) => (
        <div key={index} className="flex items-center gap-2 rounded px-2 py-1.5">
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <Skeleton className="h-4 w-12" />
        </div>
      ))}
    </div>
  );
}

export function ColumnSelectionChecklist({
  options,
  selectedValues,
  onSelectionChange,
  selectAllLabel,
  clearLabel,
  ariaLabel,
  loadingLabel = ariaLabel,
  disabled = false,
  minimumSelectionCount = 0,
  maxColumns,
  loading = false,
  searchLabel,
  searchPlaceholder,
  noSearchResultsLabel,
  clearSearchLabel,
}: ColumnSelectionChecklistProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const selectedValueSet = new Set(selectedValues);
  const allSelected = options.length > 0 && options.every(option => selectedValueSet.has(option.value));
  const normalizedSearchQuery = normalizeSearch(searchQuery.trim());
  const filteredOptions = normalizedSearchQuery
    ? options.filter(option => normalizeSearch(option.label).includes(normalizedSearchQuery))
    : options;
  const columnClasses = getChecklistColumns(maxColumns);

  return (
    <div className="space-y-2">
      <div className="flex min-w-0 items-center gap-2">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder={searchPlaceholder}
          ariaLabel={searchLabel}
          clearAriaLabel={clearSearchLabel}
          disabled={disabled || loading}
          className="min-w-0 flex-1"
        />
        <div className="flex shrink-0 gap-1">
          <Tooltip>
            <TooltipTrigger asChild>
              <ActionButton
                type="button"
                variant="outline"
                color="primary"
                icon={<ListChecks />}
                aria-label={selectAllLabel}
                disabled={disabled || loading || allSelected}
                onClick={() => onSelectionChange(options.map(option => option.value))}
              />
            </TooltipTrigger>
            <TooltipContent>{selectAllLabel}</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <ActionButton
                type="button"
                variant="outline"
                color="danger"
                icon={<ListX />}
                aria-label={clearLabel}
                disabled={disabled || loading || selectedValues.length === 0}
                onClick={() => onSelectionChange([])}
              />
            </TooltipTrigger>
            <TooltipContent>{clearLabel}</TooltipContent>
          </Tooltip>
        </div>
      </div>
      {loading ? (
        <SelectionChecklistSkeleton label={loadingLabel} maxColumns={maxColumns} />
      ) : filteredOptions.length === 0 ? (
        <div role="status">
          <TableState icon={<SearchX />} text={noSearchResultsLabel} className="min-h-32" />
        </div>
      ) : (
        <div
          role="group"
          aria-label={ariaLabel}
          className={`grid max-h-52 ${columnClasses} gap-1 overflow-y-auto`}
        >
          {filteredOptions.map(option => {
            const checked = selectedValueSet.has(option.value);
            const optionDisabled =
              disabled || (checked && selectedValues.length <= minimumSelectionCount);

            return (
              <label
                key={option.value}
                className={`flex min-w-0 cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm ${
                  checked ? 'bg-primary/10 font-medium' : 'hover:bg-muted'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={optionDisabled}
                  onChange={event =>
                    onSelectionChange(
                      event.target.checked
                        ? [...selectedValues, option.value]
                        : selectedValues.filter(value => value !== option.value)
                    )
                  }
                  className="size-4 shrink-0 rounded border-input accent-primary"
                />
                <span className="min-w-0 truncate" title={option.label}>
                  {option.label}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
