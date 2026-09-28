'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Filter, FunnelPlus, Layers3 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ActionButton } from '@/components/ui/action-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ReportParameterDefinition } from '@/api/reportServices';
import type { ReportFilterDefinition } from '@ikxvxn/databi-sharedtypes';
import { isValidDisplayDateRange } from '@/components/reports/reportDatePresets';

export type ReportFilterOperator =
  | 'equals'
  | 'notEquals'
  | 'greaterThan'
  | 'greaterThanOrEqual'
  | 'lessThan'
  | 'lessThanOrEqual'
  | 'between'
  | 'contains'
  | 'notContains'
  | 'startsWith'
  | 'endsWith'
  | 'caseSensitiveEquals';

export interface ReportFilterState {
  key: string;
  operator: ReportFilterOperator;
  value: string;
  secondValue?: string;
}

interface ReportAdvancedFiltersModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: () => void;
  dateFilters: ReportFilterDefinition[];
  parameters: ReportParameterDefinition[];
  startDateInput: string;
  endDateInput: string;
  datePreset: string;
  customPeriodActive: boolean;
  datePresetOptions: { value: string; label: string }[];
  datePresetPlaceholder: string;
  datePresetClear: string;
  dateLabels: { start: string; end: string; period: string; customPeriod: string };
  comparePreviousYear: boolean;
  groupBy: { key: string; direction: 'asc' | 'desc' }[];
  filters: ReportFilterState[];
  labels: {
    title: string;
    description: string;
    timeTitle: string;
    timeDescription: string;
    groupingTitle: string;
    groupingDescription: string;
    filtersTitle: string;
    filtersDescription: string;
    groupBy: string;
    noGrouping: string;
    filterValuePlaceholder: string;
    filterOperatorPlaceholder: string;
    dateInputPlaceholder: string;
    secondFilterValuePlaceholder: string;
    sortAscending: string;
    sortDescending: string;
    addGrouping: string;
    addFilter: string;
    remove: string;
    close: string;
    comparePreviousYear: string;
    operators: Record<ReportFilterOperator, string>;
  };
  onDatePresetChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onGroupByChange: (groups: { key: string; direction: 'asc' | 'desc' }[]) => void;
  onFiltersChange: (filters: ReportFilterState[]) => void;
  onComparePreviousYearChange: (value: boolean) => void;
  disabled?: boolean;
}

export interface ReportAdvancedFiltersValue {
  startDateInput: string;
  endDateInput: string;
  datePreset: string;
  customPeriodActive: boolean;
  groupBy: { key: string; direction: 'asc' | 'desc' }[];
  filters: ReportFilterState[];
  comparePreviousYear: boolean;
}

interface ReportAdvancedFiltersProps extends Omit<
  ReportAdvancedFiltersModalProps,
  | 'open'
  | 'onOpenChange'
  | 'onApply'
  | 'startDateInput'
  | 'endDateInput'
  | 'datePreset'
  | 'customPeriodActive'
  | 'groupBy'
  | 'filters'
  | 'comparePreviousYear'
  | 'onDatePresetChange'
  | 'onStartDateChange'
  | 'onEndDateChange'
  | 'onGroupByChange'
  | 'onFiltersChange'
  | 'onComparePreviousYearChange'
> {
  value: ReportAdvancedFiltersValue;
  triggerLabel: string;
  onApply: (value: ReportAdvancedFiltersValue) => void;
}

const numericOperators: ReportFilterOperator[] = [
  'equals',
  'notEquals',
  'greaterThan',
  'greaterThanOrEqual',
  'lessThan',
  'lessThanOrEqual',
  'between',
];
const textOperators: ReportFilterOperator[] = [
  'equals',
  'notEquals',
  'contains',
  'notContains',
  'startsWith',
  'endsWith',
  'caseSensitiveEquals',
];

function operatorsFor(type: string): ReportFilterOperator[] {
  return type.toLowerCase().includes('number') || type.toLowerCase().includes('numeric')
    ? numericOperators
    : textOperators;
}

export default function ReportAdvancedFiltersModal({
  open,
  onOpenChange,
  onApply,
  dateFilters,
  parameters,
  startDateInput,
  endDateInput,
  datePreset,
  customPeriodActive,
  datePresetOptions,
  datePresetPlaceholder,
  datePresetClear,
  dateLabels,
  comparePreviousYear,
  groupBy,
  filters,
  labels,
  onDatePresetChange,
  onStartDateChange,
  onEndDateChange,
  onGroupByChange,
  onFiltersChange,
  onComparePreviousYearChange,
  disabled = false,
}: ReportAdvancedFiltersModalProps) {
  const canApply = !dateFilters.length || isValidDisplayDateRange(startDateInput, endDateInput);

  const addGroup = () => {
    const next = parameters.find(
      (parameter) => !groupBy.some((group) => group.key === parameter.key)
    );
    if (next) onGroupByChange([...groupBy, { key: next.key, direction: 'asc' }]);
  };

  const addFilter = () => {
    const next = parameters.find(
      (parameter) => !filters.some((filter) => filter.key === parameter.key)
    );
    if (next) {
      onFiltersChange([
        ...filters,
        { key: next.key, operator: operatorsFor(next.type)[0], value: '' },
      ]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="general-modal-container flex min-h-[70vh] max-h-[90vh] w-[95vw] max-w-4xl flex-col overflow-hidden bg-background sm:w-full">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Filter className="size-5 text-primary" aria-hidden="true" />
            {labels.title}
          </DialogTitle>
          <DialogDescription>{labels.description}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          {dateFilters.length > 0 && (
            <section className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start gap-3">
                <CalendarDays className="mt-0.5 size-5 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold">{labels.timeTitle}</h3>
                  <p className="text-sm text-muted-foreground">{labels.timeDescription}</p>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label>{dateLabels.period}</Label>
                  <Select
                    value={customPeriodActive ? '__custom__' : datePreset || '__none__'}
                    onValueChange={onDatePresetChange}
                    disabled={disabled}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={datePresetPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{datePresetClear}</SelectItem>
                      <SelectItem value="__custom__">{dateLabels.customPeriod}</SelectItem>
                      {datePresetOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>{dateLabels.start}</Label>
                  <Input
                    value={startDateInput}
                    onChange={(event) => onStartDateChange(event.target.value)}
                    disabled={disabled}
                    placeholder={labels.dateInputPlaceholder}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{dateLabels.end}</Label>
                  <Input
                    value={endDateInput}
                    onChange={(event) => onEndDateChange(event.target.value)}
                    disabled={disabled}
                    placeholder={labels.dateInputPlaceholder}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={comparePreviousYear}
                  onChange={(event) => onComparePreviousYearChange(event.target.checked)}
                  disabled={disabled}
                  className="size-4 rounded border-input accent-primary"
                />
                <span>{labels.comparePreviousYear}</span>
              </label>
            </section>
          )}

          {parameters.length > 0 && (
            <section className="space-y-3 rounded-lg border p-4">
              <div className="flex items-start gap-3">
                <Layers3 className="mt-0.5 size-5 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold">{labels.groupingTitle}</h3>
                  <p className="text-sm text-muted-foreground">{labels.groupingDescription}</p>
                </div>
              </div>
              <div className="space-y-2">
                {groupBy.map((group, index) => (
                  <div className="flex gap-2" key={`${group.key}-${index}`}>
                    <Select
                      value={group.key}
                      onValueChange={(value) =>
                        onGroupByChange(
                          groupBy.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, key: value } : item
                          )
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {parameters
                          .filter(
                            (parameter) =>
                              parameter.key === group.key ||
                              !groupBy.some((item) => item.key === parameter.key)
                          )
                          .map((parameter) => (
                            <SelectItem key={parameter.key} value={parameter.key}>
                              {parameter.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={group.direction}
                      onValueChange={(value: 'asc' | 'desc') =>
                        onGroupByChange(
                          groupBy.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, direction: value } : item
                          )
                        )
                      }
                      disabled={disabled}
                    >
                      <SelectTrigger className="w-32">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="asc">{labels.sortAscending}</SelectItem>
                        <SelectItem value="desc">{labels.sortDescending}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        onGroupByChange(groupBy.filter((_, itemIndex) => itemIndex !== index))
                      }
                      aria-label={labels.remove}
                    >
                      ×
                    </Button>
                  </div>
                ))}
                {groupBy.length < parameters.length && (
                  <Button type="button" variant="outline" onClick={addGroup} disabled={disabled}>
                    {labels.addGrouping}
                  </Button>
                )}
                {groupBy.length === 0 && (
                  <p className="text-sm text-muted-foreground">{labels.noGrouping}</p>
                )}
              </div>
            </section>
          )}

          {parameters.length > 0 && (
            <section className="space-y-3 rounded-lg border p-4">
              <div>
                <h3 className="font-semibold">{labels.filtersTitle}</h3>
                <p className="text-sm text-muted-foreground">{labels.filtersDescription}</p>
              </div>
              <div className="space-y-2">
                {filters.map((filter, index) => {
                  const parameter = parameters.find((item) => item.key === filter.key);
                  if (!parameter) return null;
                  const operators = operatorsFor(parameter.type);
                  return (
                    <div
                      className="grid gap-2 sm:grid-cols-[1.2fr_1fr_1fr_auto]"
                      key={`${filter.key}-${index}`}
                    >
                      <Select
                        value={filter.key}
                        onValueChange={(value) =>
                          onFiltersChange(
                            filters.map((item, itemIndex) =>
                              itemIndex === index
                                ? {
                                    ...item,
                                    key: value,
                                    operator: operatorsFor(
                                      parameters.find(
                                        (parameterItem) => parameterItem.key === value
                                      )?.type ?? 'text'
                                    )[0],
                                  }
                                : item
                            )
                          )
                        }
                        disabled={disabled}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {parameters.map((item) => (
                            <SelectItem key={item.key} value={item.key}>
                              {item.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Select
                        value={filter.operator}
                        onValueChange={(value: ReportFilterOperator) =>
                          onFiltersChange(
                            filters.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, operator: value } : item
                            )
                          )
                        }
                        disabled={disabled}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={labels.filterOperatorPlaceholder} />
                        </SelectTrigger>
                        <SelectContent>
                          {operators.map((operator) => (
                            <SelectItem key={operator} value={operator}>
                              {labels.operators[operator]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        type={parameter.type === 'number' ? 'number' : 'text'}
                        value={filter.value}
                        onChange={(event) =>
                          onFiltersChange(
                            filters.map((item, itemIndex) =>
                              itemIndex === index ? { ...item, value: event.target.value } : item
                            )
                          )
                        }
                        placeholder={`${labels.filterValuePlaceholder} ${parameter.name}`}
                        disabled={disabled}
                      />
                      {filter.operator === 'between' && (
                        <Input
                          type="number"
                          value={filter.secondValue ?? ''}
                          onChange={(event) =>
                            onFiltersChange(
                              filters.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, secondValue: event.target.value }
                                  : item
                              )
                            )
                          }
                          placeholder={labels.secondFilterValuePlaceholder}
                          disabled={disabled}
                        />
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() =>
                          onFiltersChange(filters.filter((_, itemIndex) => itemIndex !== index))
                        }
                        aria-label={labels.remove}
                      >
                        ×
                      </Button>
                    </div>
                  );
                })}
                {filters.length < parameters.length && (
                  <Button type="button" variant="outline" onClick={addFilter} disabled={disabled}>
                    {labels.addFilter}
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="flex justify-end border-t pt-4">
          <Button type="button" onClick={onApply} disabled={disabled || !canApply}>
            {labels.close}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ReportAdvancedFilters({
  value,
  triggerLabel,
  onApply,
  labels,
  ...modalProps
}: ReportAdvancedFiltersProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (!open) setDraft(value);
  }, [open, value]);

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <ActionButton
            variant="outline"
            icon={<FunnelPlus />}
            onClick={() => setOpen(true)}
            disabled={modalProps.disabled}
            aria-label={triggerLabel}
          />
        </TooltipTrigger>
        <TooltipContent side="top">{triggerLabel}</TooltipContent>
      </Tooltip>
      <ReportAdvancedFiltersModal
        dateFilters={modalProps.dateFilters}
        parameters={modalProps.parameters}
        datePresetOptions={modalProps.datePresetOptions}
        datePresetPlaceholder={modalProps.datePresetPlaceholder}
        datePresetClear={modalProps.datePresetClear}
        dateLabels={modalProps.dateLabels}
        comparePreviousYear={draft.comparePreviousYear}
        disabled={modalProps.disabled}
        labels={labels}
        open={open}
        onOpenChange={setOpen}
        onApply={() => {
          if (
            !modalProps.dateFilters.length ||
            isValidDisplayDateRange(draft.startDateInput, draft.endDateInput)
          ) {
            onApply(draft);
            setOpen(false);
          }
        }}
        startDateInput={draft.startDateInput}
        endDateInput={draft.endDateInput}
        datePreset={draft.datePreset}
        customPeriodActive={draft.customPeriodActive}
        groupBy={draft.groupBy}
        filters={draft.filters}
        onComparePreviousYearChange={(comparePreviousYear) =>
          setDraft((current) => ({ ...current, comparePreviousYear }))
        }
        onDatePresetChange={(datePreset) =>
          setDraft((current) => ({
            ...current,
            datePreset: datePreset === '__custom__' || datePreset === '__none__' ? '' : datePreset,
            customPeriodActive: datePreset === '__custom__' ? true : false,
          }))
        }
        onStartDateChange={(startDateInput) =>
          setDraft((current) => ({
            ...current,
            startDateInput,
            datePreset: '',
            customPeriodActive: true,
          }))
        }
        onEndDateChange={(endDateInput) =>
          setDraft((current) => ({
            ...current,
            endDateInput,
            datePreset: '',
            customPeriodActive: true,
          }))
        }
        onGroupByChange={(groupBy) => setDraft((current) => ({ ...current, groupBy }))}
        onFiltersChange={(filters) => setDraft((current) => ({ ...current, filters }))}
      />
    </>
  );
}
