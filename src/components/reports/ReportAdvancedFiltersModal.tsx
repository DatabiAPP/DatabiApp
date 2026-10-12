'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Filter, FunnelPlus, Layers3 } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import ReportDialogContent from '@/components/reports/ReportDialogContent';
import ModalFooter from '@/components/appModals/ModalFooter';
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
import type { ReportPivotAggregation } from '@/components/reports/reportColumnUtils';
import type { ReportFilterDefinition } from '@ikxvxn/databi-sharedtypes';
import {
  getDateRangeForPreset,
  isCurrentYearDateRange,
  isValidDisplayDateRange,
  toDisplayDate,
  type DatePresetKey,
} from '@/components/reports/reportDatePresets';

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
  getFilterParameters?: (comparisonYears: number[]) => ReportParameterDefinition[];
  startDateInput: string;
  endDateInput: string;
  datePreset: string;
  customPeriodActive: boolean;
  datePresetOptions: { value: string; label: string }[];
  datePresetPlaceholder: string;
  datePresetClear: string;
  dateLabels: { start: string; end: string; period: string; customPeriod: string };
  canComparePreviousYear: boolean;
  availableComparisonYears: number[];
  /** Se están buscando los años con datos para el período que se edita en el modal. */
  comparisonYearsLoading: boolean;
  comparisonYears: number[];
  groupBy: { key: string; direction: 'asc' | 'desc' }[];
  filters: ReportFilterState[];
  pivot: ReportPivotFilterValue;
  pivotOptions: ReportParameterDefinition[];
  onPivotChange: (pivot: ReportPivotFilterValue) => void;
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
    cancel: string;
    pivotBy: string;
    pivotDescription: string;
    pivotNone: string;
    pivotAggregation: string;
    pivotAggregations: { sum: string };
    pivotRowMode: string;
    pivotRowModes: { detail: string; columnTotals: string };
    comparePreviousYear: string;
    comparePreviousYearDescription: string;
    comparisonYearsLoading: string;
    comparisonYearsNone: string;
    operators: Record<ReportFilterOperator, string>;
  };
  onDatePresetChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onGroupByChange: (groups: { key: string; direction: 'asc' | 'desc' }[]) => void;
  onFiltersChange: (filters: ReportFilterState[]) => void;
  onComparisonYearsChange: (value: number[]) => void;
  disabled?: boolean;
}

export interface ReportPivotFilterValue {
  key: string;
  aggregation: ReportPivotAggregation;
  rowMode: 'detail' | 'columnTotals';
}

export interface ReportAdvancedFiltersValue {
  startDateInput: string;
  endDateInput: string;
  datePreset: string;
  customPeriodActive: boolean;
  groupBy: { key: string; direction: 'asc' | 'desc' }[];
  filters: ReportFilterState[];
  comparisonYears: number[];
  pivot: ReportPivotFilterValue;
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
  | 'comparisonYears'
  | 'comparisonYearsLoading'
  | 'onDatePresetChange'
  | 'onStartDateChange'
  | 'onEndDateChange'
  | 'onGroupByChange'
  | 'onFiltersChange'
  | 'onComparisonYearsChange'
  | 'pivot'
  | 'onPivotChange'
> {
  value: ReportAdvancedFiltersValue;
  /** Distingue disponibilidad vacia de un periodo que aun no se consulto. */
  comparisonYearsKnown?: boolean;
  /** Rango (dd/mm/aaaa) al que vuelve la opción «Sin período». */
  defaultRange: { start: string; end: string };
  /**
   * Años anteriores con datos para un rango de fechas. Sirve para ofrecer la comparación sobre el
   * rango que se edita en el modal, que puede no ser el que ya está aplicado al reporte.
   */
  loadComparisonYears?: (
    startDateInput: string,
    endDateInput: string,
    signal?: AbortSignal
  ) => Promise<number[]>;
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
  getFilterParameters,
  startDateInput,
  endDateInput,
  datePreset,
  datePresetOptions,
  datePresetPlaceholder,
  datePresetClear,
  dateLabels,
  canComparePreviousYear,
  availableComparisonYears,
  comparisonYearsLoading,
  comparisonYears,
  groupBy,
  filters,
  pivot,
  pivotOptions,
  onPivotChange,
  labels,
  onDatePresetChange,
  onStartDateChange,
  onEndDateChange,
  onGroupByChange,
  onFiltersChange,
  onComparisonYearsChange,
  disabled = false,
}: ReportAdvancedFiltersModalProps) {
  const canApply = !dateFilters.length || isValidDisplayDateRange(startDateInput, endDateInput);
  const canCompareCurrentRange = isCurrentYearDateRange(startDateInput, endDateInput);
  const datesDisabled = disabled || Boolean(datePreset);
  const [comparisonYearPickerOpen, setComparisonYearPickerOpen] = useState(false);
  const filterParameters = getFilterParameters?.(comparisonYears) ?? parameters;
  const activeFilters = filters.filter((filter) =>
    filterParameters.some((parameter) => parameter.key === filter.key)
  );

  const addGroup = () => {
    const next = parameters.find(
      (parameter) => !groupBy.some((group) => group.key === parameter.key)
    );
    if (next) onGroupByChange([...groupBy, { key: next.key, direction: 'asc' }]);
  };

  const addFilter = () => {
    const next = filterParameters.find(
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
      <ReportDialogContent title={labels.title} description={labels.description} icon={Filter}>

        <div className="space-y-5 [&_input]:min-w-0 [&_button]:min-w-0">
          {dateFilters.length > 0 && (
            <section className="space-y-3">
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
                    value={datePreset || '__none__'}
                    onValueChange={onDatePresetChange}
                    disabled={disabled}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={datePresetPlaceholder} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{datePresetClear}</SelectItem>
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
                    disabled={datesDisabled}
                    placeholder={labels.dateInputPlaceholder}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{dateLabels.end}</Label>
                  <Input
                    value={endDateInput}
                    onChange={(event) => onEndDateChange(event.target.value)}
                    disabled={datesDisabled}
                    placeholder={labels.dateInputPlaceholder}
                  />
                </div>
              </div>
              {canComparePreviousYear && (
                <div className="space-y-2 border-t pt-3">
                  <div>
                    <p className="text-sm font-medium">{labels.comparePreviousYear}</p>
                    <p className="text-xs text-muted-foreground">
                      Selecciona uno o varios años para comparar este mismo período.
                    </p>
                  </div>
                  {canCompareCurrentRange && comparisonYearsLoading && (
                    <p className="text-xs text-muted-foreground" role="status">
                      {labels.comparisonYearsLoading}
                    </p>
                  )}
                  {canCompareCurrentRange &&
                    !comparisonYearsLoading &&
                    availableComparisonYears.length === 0 && (
                      <p className="text-xs text-muted-foreground">{labels.comparisonYearsNone}</p>
                    )}
                  {canCompareCurrentRange &&
                    !comparisonYearsLoading &&
                    availableComparisonYears.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm text-muted-foreground">Comparar con:</span>
                          <Button
                            type="button"
                            variant="outline"
                            className="justify-between font-normal sm:w-72"
                            aria-expanded={comparisonYearPickerOpen}
                            disabled={disabled || !canCompareCurrentRange}
                            onClick={() => setComparisonYearPickerOpen((open) => !open)}
                          >
                            {comparisonYears.length === 0
                              ? 'Seleccionar años'
                              : `${comparisonYears.length} año${comparisonYears.length === 1 ? '' : 's'} seleccionado${comparisonYears.length === 1 ? '' : 's'}`}
                          </Button>
                          {comparisonYears.length > 0 && (
                            <span className="text-xs text-muted-foreground">
                              {comparisonYears
                                .slice()
                                .sort((a, b) => b - a)
                                .join(', ')}
                            </span>
                          )}
                        </div>
                        {comparisonYearPickerOpen && (
                          <div className="space-y-2 rounded-md border bg-background p-2">
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => onComparisonYearsChange(availableComparisonYears)}
                                disabled={disabled}
                              >
                                Todos
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => onComparisonYearsChange([])}
                                disabled={disabled || comparisonYears.length === 0}
                              >
                                Limpiar
                              </Button>
                            </div>
                            <div className="grid max-h-52 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-4">
                              {availableComparisonYears.map((year) => {
                                const selected = comparisonYears.includes(year);
                                return (
                                  <label
                                    key={year}
                                    className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm ${
                                      selected ? 'bg-primary/10 font-medium' : 'hover:bg-muted'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={(event) =>
                                        onComparisonYearsChange(
                                          event.target.checked
                                            ? [...comparisonYears, year]
                                            : comparisonYears.filter(
                                                (selectedYear) => selectedYear !== year
                                              )
                                        )
                                      }
                                      disabled={disabled}
                                      className="size-4 rounded border-input accent-primary"
                                    />
                                    {year}
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  {!canCompareCurrentRange && (
                    <p className="text-xs text-muted-foreground">
                      {labels.comparePreviousYearDescription}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {!dateFilters.length && canComparePreviousYear && (
            <section className="space-y-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={comparisonYears.length > 0}
                  onChange={(event) =>
                    onComparisonYearsChange(event.target.checked ? availableComparisonYears : [])
                  }
                  disabled={disabled}
                  className="size-4 rounded border-input accent-primary"
                />
                <span>{labels.comparePreviousYear}</span>
              </label>
            </section>
          )}

          {parameters.length > 0 && (
            <section className="space-y-3 border-t border-border pt-4">
              <div className="flex items-start gap-3">
                <Layers3 className="mt-0.5 size-5 text-primary" aria-hidden="true" />
                <div>
                  <h3 className="font-semibold">{labels.groupingTitle}</h3>
                  <p className="text-sm text-muted-foreground">{labels.groupingDescription}</p>
                </div>
              </div>
              <div className="space-y-2">
                {groupBy.map((group, index) => (
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto]" key={`${group.key}-${index}`}>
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
                      <SelectTrigger className="col-span-2 w-full sm:col-span-1">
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
                      <SelectTrigger className="w-full">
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

          {pivotOptions.length > 0 && (
            <section className="space-y-3 border-t border-border pt-4">
              <div>
                <h3 className="font-semibold">{labels.pivotBy}</h3>
                <p className="text-sm text-muted-foreground">{labels.pivotDescription}</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="min-w-0 space-y-1.5">
                  <Label>{labels.pivotBy}</Label>
                  <Select value={pivot.key || '__none__'} disabled={disabled}
                    onValueChange={(key) => onPivotChange({ ...pivot, key: key === '__none__' ? '' : key })}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{labels.pivotNone}</SelectItem>
                      {pivotOptions.map((parameter) => (
                        <SelectItem key={parameter.key} value={parameter.key}>{parameter.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {pivot.key && (
                  <>
                    <div className="min-w-0 space-y-1.5">
                      <Label>{labels.pivotAggregation}</Label>
                      <Select value={pivot.aggregation} disabled={disabled}
                        onValueChange={() => onPivotChange({ ...pivot, aggregation: 'sum' })}>
                        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="sum">{labels.pivotAggregations.sum}</SelectItem></SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <Label>{labels.pivotRowMode}</Label>
                      <Select value={pivot.rowMode} disabled={disabled}
                        onValueChange={(rowMode: 'detail' | 'columnTotals') => onPivotChange({ ...pivot, rowMode })}>
                        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="detail">{labels.pivotRowModes.detail}</SelectItem>
                          <SelectItem value="columnTotals">{labels.pivotRowModes.columnTotals}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </div>
            </section>
          )}

          {filterParameters.length > 0 && (
            <section className="space-y-3 border-t border-border pt-4">
              <div>
                <h3 className="font-semibold">{labels.filtersTitle}</h3>
                <p className="text-sm text-muted-foreground">{labels.filtersDescription}</p>
              </div>
              <div className="space-y-2">
                {filters.map((filter, index) => {
                  const parameter = filterParameters.find((item) => item.key === filter.key);
                  if (!parameter) return null;
                  const operators = operatorsFor(parameter.type);
                  return (
                    <div
                      className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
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
                                      filterParameters.find(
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
                          {filterParameters.map((item) => (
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
                {activeFilters.length < filterParameters.length && (
                  <Button type="button" variant="outline" onClick={addFilter} disabled={disabled}>
                    {labels.addFilter}
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>

        <ModalFooter primaryText={labels.close} secondaryText={labels.cancel}
          onPrimary={onApply} onSecondary={() => onOpenChange(false)} primaryDisabled={disabled || !canApply} />
      </ReportDialogContent>
    </Dialog>
  );
}

// Entre el momento de teclear una fecha y el de pedir los años al servidor se espera un poco.
const COMPARISON_YEARS_DEBOUNCE_MS = 400;

type DraftPatch = Partial<ReportAdvancedFiltersValue>;

// La comparación solo existe para rangos dentro del año actual: si el borrador sale de ahí, las
// selecciones de años dejan de tener sentido y se descartan (si no, «Aplicar» quedaría bloqueado).
function patchDraft(
  current: ReportAdvancedFiltersValue,
  patch: DraftPatch
): ReportAdvancedFiltersValue {
  const next = { ...current, ...patch };
  return isCurrentYearDateRange(next.startDateInput, next.endDateInput)
    ? next
    : { ...next, comparisonYears: [] };
}

export function ReportAdvancedFilters({
  value,
  triggerLabel,
  onApply,
  labels,
  defaultRange,
  loadComparisonYears,
  comparisonYearsKnown = true,
  ...modalProps
}: ReportAdvancedFiltersProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [fetchedYears, setFetchedYears] = useState<{ key: string; years: number[] } | null>(null);

  useEffect(() => {
    if (!open) setDraft(value);
  }, [open, value]);

  useEffect(() => {
    if (!open) setFetchedYears(null);
  }, [open]);

  // La disponibilidad se consulta al abrir, o al editar un rango distinto del ya conocido.
  const draftRangeKey = `${draft.startDateInput}|${draft.endDateInput}`;
  const appliedRangeKey = `${value.startDateInput}|${value.endDateInput}`;
  const draftComparable = isCurrentYearDateRange(draft.startDateInput, draft.endDateInput);
  const needsFetch =
    open &&
    modalProps.canComparePreviousYear &&
    draftComparable &&
    (draftRangeKey !== appliedRangeKey || !comparisonYearsKnown) &&
    Boolean(loadComparisonYears);

  useEffect(() => {
    if (!needsFetch || !loadComparisonYears || fetchedYears?.key === draftRangeKey) return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      loadComparisonYears(draft.startDateInput, draft.endDateInput, controller.signal)
        .then((years) => !cancelled && setFetchedYears({ key: draftRangeKey, years }))
        .catch(() => !cancelled && setFetchedYears({ key: draftRangeKey, years: [] }));
    }, COMPARISON_YEARS_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    needsFetch,
    loadComparisonYears,
    fetchedYears,
    draftRangeKey,
    draft.startDateInput,
    draft.endDateInput,
  ]);

  const fetchedForDraft = fetchedYears?.key === draftRangeKey ? fetchedYears.years : null;
  const comparisonYearsLoading = needsFetch && fetchedForDraft === null;
  const availableForDraft = !draftComparable
    ? []
    : draftRangeKey === appliedRangeKey && comparisonYearsKnown
      ? modalProps.availableComparisonYears
      : (fetchedForDraft ?? []);

  // Una vez conocidos los años del rango editado, se quitan los seleccionados que no tienen datos.
  useEffect(() => {
    if (!open || fetchedForDraft === null) return;
    setDraft((current) => {
      const kept = current.comparisonYears.filter((year) => fetchedForDraft.includes(year));
      return kept.length === current.comparisonYears.length
        ? current
        : { ...current, comparisonYears: kept };
    });
  }, [open, fetchedForDraft]);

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
        pivotOptions={modalProps.pivotOptions}
        pivot={draft.pivot}
        onPivotChange={(pivot) => setDraft((current) => ({ ...current, pivot }))}
        getFilterParameters={modalProps.getFilterParameters}
        datePresetOptions={modalProps.datePresetOptions}
        datePresetPlaceholder={modalProps.datePresetPlaceholder}
        datePresetClear={modalProps.datePresetClear}
        dateLabels={modalProps.dateLabels}
        canComparePreviousYear={modalProps.canComparePreviousYear}
        availableComparisonYears={availableForDraft}
        comparisonYearsLoading={comparisonYearsLoading}
        comparisonYears={draft.comparisonYears}
        disabled={modalProps.disabled}
        labels={labels}
        open={open}
        onOpenChange={setOpen}
        onApply={() => {
          if (
            (!modalProps.dateFilters.length ||
              isValidDisplayDateRange(draft.startDateInput, draft.endDateInput)) &&
            (!draft.comparisonYears.length ||
              isCurrentYearDateRange(draft.startDateInput, draft.endDateInput))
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
        onComparisonYearsChange={(comparisonYears) =>
          setDraft((current) => ({ ...current, comparisonYears }))
        }
        onDatePresetChange={(datePreset) =>
          setDraft((current) => {
            if (datePreset === '__custom__') {
              return patchDraft(current, { datePreset: '', customPeriodActive: true });
            }
            if (datePreset === '__none__') {
              return patchDraft(current, {
                datePreset: '',
                customPeriodActive: false,
                startDateInput: defaultRange.start,
                endDateInput: defaultRange.end,
              });
            }
            // Al elegir un período predefinido las fechas del modal pasan a ser las de ese período
            // (antes seguían mostrando las anteriores y la comparación quedaba deshabilitada).
            const range = getDateRangeForPreset(datePreset as DatePresetKey);
            return patchDraft(current, {
              datePreset,
              customPeriodActive: false,
              startDateInput: toDisplayDate(range.startDate),
              endDateInput: toDisplayDate(range.endDate),
            });
          })
        }
        onStartDateChange={(startDateInput) =>
          setDraft((current) =>
            patchDraft(current, { startDateInput, datePreset: '', customPeriodActive: false })
          )
        }
        onEndDateChange={(endDateInput) =>
          setDraft((current) =>
            patchDraft(current, { endDateInput, datePreset: '', customPeriodActive: false })
          )
        }
        onGroupByChange={(groupBy) => setDraft((current) => ({ ...current, groupBy }))}
        onFiltersChange={(filters) => setDraft((current) => ({ ...current, filters }))}
      />
    </>
  );
}
