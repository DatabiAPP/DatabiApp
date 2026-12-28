'use client';

import { useId, useState } from 'react';
import { SearchX } from 'lucide-react';
import { SearchInput } from '@/components/searchInput';
import { SelectionActionButtons } from '@/components/selectionActionButtons';
import { TableState } from '@/components/tableState';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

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
  maxHeightClassName?: string;
  fillHeight?: boolean;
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
  fillHeight = false,
}: {
  label: string;
  maxColumns: 3 | 5;
  fillHeight?: boolean;
}) {
  const columnClasses = getChecklistColumns(maxColumns);
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className={`grid ${fillHeight ? 'min-h-0 flex-1 content-start' : 'max-h-52'} ${columnClasses} gap-1 overflow-hidden`}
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
  maxHeightClassName = 'max-h-52 overflow-y-auto',
  fillHeight = false,
  loading = false,
  searchLabel,
  searchPlaceholder,
  noSearchResultsLabel,
  clearSearchLabel,
}: ColumnSelectionChecklistProps) {
  const searchId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const selectedValueSet = new Set(selectedValues);
  const allSelected = options.length > 0 && options.every(option => selectedValueSet.has(option.value));
  const normalizedSearchQuery = normalizeSearch(searchQuery.trim());
  const filteredOptions = normalizedSearchQuery
    ? options.filter(option => normalizeSearch(option.label).includes(normalizedSearchQuery))
    : options;
  const columnClasses = getChecklistColumns(maxColumns);

  return (
    <div className={fillHeight ? 'flex min-h-0 flex-1 flex-col gap-2' : 'space-y-2'}>
      <div className="flex min-w-0 shrink-0 items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor={searchId}>{searchLabel}</Label>
          <SearchInput
            id={searchId}
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={searchPlaceholder}
            ariaLabel={searchLabel}
            clearAriaLabel={clearSearchLabel}
            disabled={disabled || loading}
            className="min-w-0 flex-1"
          />
        </div>
        <SelectionActionButtons
          selectAllLabel={selectAllLabel}
          clearLabel={clearLabel}
          selectAllDisabled={disabled || loading || allSelected}
          clearDisabled={disabled || loading || selectedValues.length === 0}
          onSelectAll={() => onSelectionChange(options.map(option => option.value))}
          onClear={() => onSelectionChange([])}
        />
      </div>
      {loading ? (
        <SelectionChecklistSkeleton label={loadingLabel} maxColumns={maxColumns} fillHeight={fillHeight} />
      ) : filteredOptions.length === 0 ? (
        <div role="status" className={fillHeight ? 'flex min-h-0 flex-1 items-center justify-center' : undefined}>
          <TableState icon={<SearchX />} text={noSearchResultsLabel} className={fillHeight ? 'min-h-0 py-8' : 'min-h-32'} />
        </div>
      ) : (
        <div
          role="group"
          aria-label={ariaLabel}
          className={`grid ${
            fillHeight ? 'min-h-0 flex-1 content-start overflow-y-auto overscroll-contain pr-1' : maxHeightClassName
          } ${columnClasses} gap-1`}
        >
          {filteredOptions.map(option => {
            const checked = selectedValueSet.has(option.value);
            const optionDisabled =
              disabled || (checked && selectedValues.length <= minimumSelectionCount);

            return (
              <label
                key={option.value}
                className={`flex min-h-9 min-w-0 cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-1.5 text-sm font-normal transition-colors motion-reduce:transition-none [@media(pointer:coarse)]:min-h-11 ${
                  checked ? 'border-primary/30 bg-primary/5' : 'border-border hover:bg-muted/40'
                }`}
              >
                <Checkbox
                  checked={checked}
                  disabled={optionDisabled}
                  onChange={event =>
                    onSelectionChange(
                      event.target.checked
                        ? [...selectedValues, option.value]
                        : selectedValues.filter(value => value !== option.value)
                    )
                  }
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
