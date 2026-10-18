'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Columns3,
  Filter,
  FunnelPlus,
  Layers3,
  ListFilter,
  Sigma,
  Trash2,
  Equal,
  EqualNot,
  CaseSensitive,
  SquareDashed,
  SquareDot,
  SquareCheck,
  SquareChevronLeft,
  SquareChevronRight,
  X,
  CircleAlert,
  ListOrdered,
  ListChecks,
  ListX,
  Eye,
  SearchX,
  type LucideIcon,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import SearchableListModalContent from '@/components/appModals/SearchableListModalContent';
import { TableState } from '@/components/tableState';
import { SearchInput } from '@/components/searchInput';
import { SearchableFieldAddControl } from '@/components/fieldAddControl';
import { ExpandableListItem } from '@/components/expandableListItem';
import { StatItem } from '@/components/statItem';
import { getParameterTypeIcon } from '@/config/pagesSchema';
import { getLocaleTexts } from '@/i18n';
import { toEnumValue } from '@/lib/utils';
import ModalFooter from '@/components/appModals/ModalFooter';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ActionButton } from '@/components/ui/action-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ReportParameterDefinition } from '@/api/reportServices';
import {
  isNumericParameterType,
  type ReportFilterDefinition,
  type ReportPivotFilterValue,
  type ReportSortState,
  VirtualParameterTypeEnum,
} from '@ikxvxn/databi-sharedtypes';
import {
  getReportFilterOperators,
  isEmptyFilterOperator,
  validateReportFilter,
  validateReportDateRange,
  validateReportVisibleColumns,
  buildReportRankingSchema,
  DEFAULT_REPORT_RANKING,
  type ReportRanking,
  type ReportFilterOperator,
  type ReportFilterState,
} from '@/app/validators/clientReportValidation';
import {
  getDateRangeForPreset,
  isCurrentYearDateRange,
  toDisplayDate,
  type DatePresetKey,
} from '@/components/reports/reportDatePresets';

const operatorPresentation: Record<ReportFilterOperator, { icon?: LucideIcon; symbol?: string }> = {
  isEmpty: { icon: SquareDashed },
  isNotEmpty: { icon: SquareDot },
  equals: { icon: Equal },
  notEquals: { icon: EqualNot },
  greaterThan: { symbol: '>' },
  greaterThanOrEqual: { symbol: '≥' },
  lessThan: { symbol: '<' },
  lessThanOrEqual: { symbol: '≤' },
  between: { symbol: '↔' },
  contains: { icon: SquareCheck },
  notContains: { icon: SquareDashed },
  startsWith: { icon: SquareChevronRight },
  endsWith: { icon: SquareChevronLeft },
  caseSensitiveEquals: { icon: CaseSensitive },
};

const getContextOperators = (type: string): ReportFilterOperator[] => {
  const parameterType = toEnumValue(VirtualParameterTypeEnum, type, VirtualParameterTypeEnum.text);
  return parameterType === VirtualParameterTypeEnum.category ||
    parameterType === VirtualParameterTypeEnum.geolocation
    ? ['equals', 'notEquals', 'isEmpty', 'isNotEmpty']
    : getReportFilterOperators(type);
};

const AnimatedError = ({
  id,
  message,
  fallbackMessage,
}: {
  id: string;
  message?: string;
  fallbackMessage?: string;
}) => {
  return (
    <div
      id={`${id}-transition`}
      className="expandable-list-content"
      data-state={message ? 'open' : 'closed'}
      aria-hidden={!message}
    >
      <div className="min-h-0 overflow-hidden">
        <p id={id} className="hint-error-text" role={message ? 'alert' : undefined}>
          {message ?? fallbackMessage}
        </p>
      </div>
    </div>
  );
};

type SelectionOption = { value: string; label: string };

const ExpandableReportSection = ({
  id,
  title,
  description,
  Icon,
  expanded,
  onExpandedChange,
  withBackground = true,
  iconStatus,
  children,
}: {
  id: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  withBackground?: boolean;
  iconStatus: 'inactive' | 'active' | 'error';
  children: React.ReactNode;
}) => {
  return (
    <ExpandableListItem
      id={id}
      title={title}
      description={description}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      withBackground={withBackground}
      iconStatus={iconStatus}
      icon={<Icon className="size-4" aria-hidden="true" />}
    >
      <div className="space-y-4">{children}</div>
    </ExpandableListItem>
  );
};

const normalizeSelectionSearch = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

const getSectionStatus = (configured: boolean, invalid = false) =>
  configured ? (invalid ? 'error' : 'active') : 'inactive';

const getChecklistColumns = (maxColumns: 3 | 5) =>
  maxColumns === 3
    ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5';

const SelectionChecklist = ({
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
}: {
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
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const selectedValueSet = new Set(selectedValues);
  const allSelected = options.length > 0 && options.every((option) => selectedValueSet.has(option.value));
  const normalizedSearchQuery = normalizeSelectionSearch(searchQuery.trim());
  const filteredOptions = normalizedSearchQuery
    ? options.filter((option) =>
        normalizeSelectionSearch(option.label).includes(normalizedSearchQuery)
      )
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
              onClick={() => onSelectionChange(options.map((option) => option.value))}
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
        <SelectionChecklistSkeleton
          label={loadingLabel}
          maxColumns={maxColumns}
        />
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
          {filteredOptions.map((option) => {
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
                  onChange={(event) =>
                    onSelectionChange(
                      event.target.checked
                        ? [...selectedValues, option.value]
                        : selectedValues.filter((value) => value !== option.value)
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
};

const SelectionChecklistSkeleton = ({
  label,
  maxColumns,
}: {
  label: string;
  maxColumns: 3 | 5;
}) => {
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
};

interface ReportAdvancedFiltersModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (groups: ReportSortState[]) => void;
  dateFilters: ReportFilterDefinition[];
  parameters: ReportParameterDefinition[];
  getFilterParameters?: (comparisonYears: number[]) => ReportParameterDefinition[];
  getFilterValues?: (key: string, comparisonYears: number[]) => string[];
  startDateInput: string;
  endDateInput: string;
  datePreset: string;
  datePresetOptions: { value: string; label: string }[];
  datePresetPlaceholder: string;
  datePresetClear: string;
  dateLabels: { start: string; end: string; period: string };
  canComparePreviousYear: boolean;
  availableComparisonYears: number[];
  /** Se están buscando los años con datos para el período que se edita en el modal. */
  comparisonYearsLoading: boolean;
  comparisonYears: number[];
  groupBy: ReportSortState[];
  filters: ReportFilterState[];
  pivot: ReportPivotFilterValue;
  pivotOptions: ReportParameterDefinition[];
  onPivotChange: (pivot: ReportPivotFilterValue) => void;
  ranking?: ReportRanking;
  onRankingChange?: (ranking: ReportRanking) => void;
  columns?: { key: string; label: string }[];
  getColumns?: (
    groups: ReportSortState[],
    pivot: ReportPivotFilterValue,
    years: number[]
  ) => { key: string; label: string }[];
  hiddenColumnKeys?: string[];
  onHiddenColumnKeysChange?: (keys: string[]) => void;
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
    filterBy: string;
    boolTrue: string;
    boolFalse: string;
    filterValuePlaceholder: string;
    filterValueUndefined: string;
    filterOperatorLabel: string;
    filterValueLabel: string;
    filterValueStartLabel: string;
    filterValueEndLabel: string;
    dateInputPlaceholder: string;
    groupingLevel: string;
    moveGroupingUp: string;
    moveGroupingDown: string;
    groupingDisabledByPivot: string;
    groupingPivotDimension: string;
    addGrouping: string;
    addFilter: string;
    remove: string;
    applyFilters: string;
    cancel: string;
    pivotBy: string;
    pivotDescription: string;
    columnVisibilityDescription: string;
    pivotNone: string;
    pivotAggregation: string;
    pivotAggregations: { sum: string };
    pivotRowMode: string;
    pivotRowModes: { detail: string; columnTotals: string };
    comparisonYearsLoading: string;
    comparisonYearsNone: string;
    comparisonYearsSelect: string;
    comparisonYearsSelectAll: string;
    comparisonYearsClear: string;
    selectionSearchLabel: string;
    comparisonYearsSearchPlaceholder: string;
    columnVisibilitySearchPlaceholder: string;
    selectionSearchNoResults: string;
    selectionSearchClearLabel: string;
    operators: Record<ReportFilterOperator, string>;
  };
  onDatePresetChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onGroupByChange: (groups: ReportSortState[]) => void;
  onFiltersChange: (filters: ReportFilterState[]) => void;
  onComparisonYearsChange: (value: number[]) => void;
  disabled?: boolean;
}

export interface ReportAdvancedFiltersValue {
  startDateInput: string;
  endDateInput: string;
  datePreset: string;
  customPeriodActive: boolean;
  groupBy: ReportSortState[];
  filters: ReportFilterState[];
  comparisonYears: number[];
  pivot: ReportPivotFilterValue;
  ranking?: ReportRanking;
  hiddenColumnKeys?: string[];
}

interface ReportAdvancedFiltersProps extends Omit<
  ReportAdvancedFiltersModalProps,
  | 'open'
  | 'onOpenChange'
  | 'onApply'
  | 'startDateInput'
  | 'endDateInput'
  | 'datePreset'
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
  | 'ranking'
  | 'onRankingChange'
  | 'hiddenColumnKeys'
  | 'onHiddenColumnKeysChange'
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

export default function ReportAdvancedFiltersModal({
  open,
  onOpenChange,
  onApply,
  dateFilters,
  parameters,
  getFilterParameters,
  getFilterValues,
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
  ranking = DEFAULT_REPORT_RANKING,
  onRankingChange,
  columns = [],
  hiddenColumnKeys = [],
  onHiddenColumnKeysChange,
  labels,
  onDatePresetChange,
  onStartDateChange,
  onEndDateChange,
  onGroupByChange,
  onFiltersChange,
  onComparisonYearsChange,
  disabled = false,
}: ReportAdvancedFiltersModalProps) {
  const canCompareCurrentRange = isCurrentYearDateRange(startDateInput, endDateInput);
  const datesDisabled = disabled || Boolean(datePreset);
  const [expandedFilterIndex, setExpandedFilterIndex] = useState<number | null>(null);
  const formId = useId();
  const availableGroups = parameters.filter(
    (parameter) =>
      parameter.key !== pivot.key && !groupBy.some((group) => group.key === parameter.key)
  );
  const filterParameters = getFilterParameters?.(comparisonYears) ?? parameters;
  const firstSection = dateFilters.length > 0
    ? 'period'
    : filterParameters.length > 0 || filters.length > 0
      ? 'filters'
      : parameters.length > 0 && comparisonYears.length === 0 ? 'grouping' : 'ranking';
  const [expandedSection, setExpandedSection] = useState<string | null>(
    firstSection
  );
  useEffect(() => {
    if (open) return;
    setExpandedSection(firstSection);
    setExpandedFilterIndex(null);
  }, [open, firstSection]);
  const getSectionProps = (section: string) => ({
    id: `${formId}-section-${section}`,
    expanded: expandedSection === section,
    onExpandedChange: (expanded: boolean) => setExpandedSection(expanded ? section : null),
  });
  const locale = getLocaleTexts();
  const presentationTexts = locale.pages.clientReports;
  const parameterTypeLabels = locale.pages.parameters.modal.types;
  const filterValidations = filters.map((filter) => {
    const parameter = filterParameters.find((item) => item.key === filter.key);
    const validation = validateReportFilter(filter, parameter?.type);
    return parameter ? validation : {
      success: false,
      fieldErrors: { ...validation.fieldErrors, key: presentationTexts.filterValidation.fieldRequired },
    };
  });
  const hasInvalidFilters = filterValidations.some((validation) => !validation.success);
  const groupingDisabledByPivot = Boolean(pivot.key && pivot.rowMode === 'columnTotals');
  const hasInvalidGroups = groupBy.some((group) =>
    !parameters.some((parameter) => parameter.key === group.key)
  );
  const pivotValid = !pivot.key || (
    pivotOptions.some((option) => option.key === pivot.key) &&
    pivot.aggregation === 'sum' && ['detail', 'columnTotals'].includes(pivot.rowMode)
  );
  const dateValidation = dateFilters.length
    ? validateReportDateRange(startDateInput, endDateInput)
    : null;
  const dateErrors = dateValidation?.fieldErrors ?? {};
  const columnValidation = validateReportVisibleColumns(hiddenColumnKeys, columns);
  const rankingValidation = buildReportRankingSchema().safeParse(ranking);
  const rankingErrors = rankingValidation.success
    ? {}
    : Object.fromEntries(
        rankingValidation.error.issues.map((issue) => [String(issue.path[0]), issue.message])
      );
  const numericParameters = filterParameters.filter((parameter) =>
    isNumericParameterType(parameter.type)
  );
  const columnOptions = columns;
  const rankingFieldValid = ranking.mode === 'none' ||
    numericParameters.some((parameter) => parameter.key === ranking.key);
  const canApply =
    (dateValidation?.success ?? true) && !hasInvalidFilters &&
    rankingValidation.success && columnValidation.success && rankingFieldValid &&
    !hasInvalidGroups && pivotValid;
  if (
    !rankingFieldValid
  ) {
    rankingErrors.key = presentationTexts.filterValidation.fieldRequired;
  }

  const addGroup = (key: string) => {
    if (
      disabled ||
      groupingDisabledByPivot ||
      !availableGroups.some((parameter) => parameter.key === key)
    ) return;
    onGroupByChange([...groupBy, { key, direction: 'asc' }]);
  };

  const applyChanges = () => {
    onApply(groupBy);
    setExpandedSection(firstSection);
    setExpandedFilterIndex(null);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setExpandedSection(firstSection);
      setExpandedFilterIndex(null);
    }
    onOpenChange(nextOpen);
  };

  const addFilter = (key: string) => {
    const next = filterParameters.find((parameter) => parameter.key === key);
    if (next && !disabled) {
      onFiltersChange([
        ...filters,
        { key: next.key, operator: getContextOperators(next.type)[0], value: '' },
      ]);
      setExpandedFilterIndex(filters.length);
    }
  };

  const updateFilter = (index: number, patch: Partial<ReportFilterState>) => {
    onFiltersChange(
      filters.map((filter, filterIndex) =>
        filterIndex === index ? { ...filter, ...patch } : filter
      )
    );
  };

  const moveGroup = (index: number, offset: -1 | 1) => {
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= groupBy.length) return;
    const next = [...groupBy];
    [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
    onGroupByChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <SearchableListModalContent
        title={labels.title}
        description={labels.description}
        icon={Filter}
        footer={
          <ModalFooter
            primaryText={labels.applyFilters}
            secondaryText={labels.cancel}
            onPrimary={applyChanges}
            onSecondary={() => handleOpenChange(false)}
            primaryDisabled={disabled || !canApply}
          />
        }
      >
        <div className="space-y-4 [&_input]:min-w-0 [&_button]:min-w-0">
          {dateFilters.length > 0 && (
            <ExpandableReportSection
              {...getSectionProps('period')}
                title={labels.timeTitle}
                description={labels.timeDescription}
                Icon={CalendarDays}
              iconStatus={
                getSectionStatus(Boolean(datePreset || startDateInput || endDateInput || comparisonYears.length),
                  dateValidation?.success === false)
              }
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-1">
                  <Label htmlFor={`${formId}-period`}>{dateLabels.period}</Label>
                  <Select
                    value={datePreset || '__none__'}
                    onValueChange={onDatePresetChange}
                    disabled={disabled}
                  >
                    <SelectTrigger id={`${formId}-period`}>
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
                  <Label htmlFor={`${formId}-start`} className="font-light">
                    {dateLabels.start}
                  </Label>
                  <Input
                    id={`${formId}-start`}
                    value={startDateInput}
                    className="font-light"
                    onChange={(event) => onStartDateChange(event.target.value)}
                    disabled={datesDisabled}
                    placeholder={labels.dateInputPlaceholder}
                    aria-invalid={Boolean(dateErrors.startDateInput)}
                    aria-describedby={
                      dateErrors.startDateInput ? `${formId}-start-error` : undefined
                    }
                  />
                  <AnimatedError
                    id={`${formId}-start-error`}
                    message={dateErrors.startDateInput}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${formId}-end`} className="font-light">
                    {dateLabels.end}
                  </Label>
                  <Input
                    id={`${formId}-end`}
                    value={endDateInput}
                    className="font-light"
                    onChange={(event) => onEndDateChange(event.target.value)}
                    disabled={datesDisabled}
                    placeholder={labels.dateInputPlaceholder}
                    aria-invalid={Boolean(dateErrors.endDateInput)}
                    aria-describedby={dateErrors.endDateInput ? `${formId}-end-error` : undefined}
                  />
                  <AnimatedError id={`${formId}-end-error`} message={dateErrors.endDateInput} />
                </div>
              </div>
              {canComparePreviousYear && (
                <div className="space-y-2 border-t pt-3">
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">
                      {labels.comparisonYearsSelect}
                    </legend>
                    {canCompareCurrentRange &&
                      !comparisonYearsLoading &&
                      availableComparisonYears.length === 0 && (
                        <p className="text-xs text-muted-foreground">
                          {labels.comparisonYearsNone}
                        </p>
                      )}
                    {canCompareCurrentRange &&
                      (comparisonYearsLoading || availableComparisonYears.length > 0) && (
                        <SelectionChecklist
                          ariaLabel={labels.comparisonYearsSelect}
                          loadingLabel={labels.comparisonYearsLoading}
                          options={availableComparisonYears.map((year) => ({
                            value: String(year),
                            label: String(year),
                          }))}
                          selectedValues={comparisonYears.map(String)}
                          onSelectionChange={(values) =>
                            onComparisonYearsChange(values.map(Number))
                          }
                          selectAllLabel={labels.comparisonYearsSelectAll}
                          clearLabel={labels.comparisonYearsClear}
                          searchLabel={labels.selectionSearchLabel}
                          searchPlaceholder={labels.comparisonYearsSearchPlaceholder}
                          noSearchResultsLabel={labels.selectionSearchNoResults}
                          clearSearchLabel={labels.selectionSearchClearLabel}
                          disabled={disabled}
                          loading={comparisonYearsLoading}
                          maxColumns={5}
                        />
                      )}
                  </fieldset>
                </div>
              )}
            </ExpandableReportSection>
          )}

          {(filterParameters.length > 0 || filters.length > 0) && (
            <ExpandableReportSection
              {...getSectionProps('filters')}
                title={labels.filtersTitle}
                description={labels.filtersDescription}
                Icon={ListFilter}
              iconStatus={getSectionStatus(filters.length > 0, hasInvalidFilters)}
            >
              <div className="space-y-2">
                <SearchableFieldAddControl
                  ariaLabel={labels.filterBy}
                  addLabel={labels.addFilter}
                  options={filterParameters}
                  onAdd={addFilter}
                  disabled={disabled}
                />
                {filters.map((filter, index) => {
                  const parameter = filterParameters.find((item) => item.key === filter.key);
                  const parameterName = parameter?.name ?? filter.key;
                  const parameterTypeName = parameter?.type ?? 'text';
                  const operators = getContextOperators(parameterTypeName);
                  if (
                    !operators.includes(filter.operator) &&
                    getReportFilterOperators(parameterTypeName).includes(filter.operator)
                  ) {
                    operators.push(filter.operator);
                  }
                  const ParameterTypeIcon = getParameterTypeIcon(parameterTypeName);
                  const parameterType = toEnumValue(
                    VirtualParameterTypeEnum,
                    parameterTypeName,
                    isNumericParameterType(parameterTypeName)
                      ? VirtualParameterTypeEnum.numeric_continuous
                      : VirtualParameterTypeEnum.text
                  );
                  const selectValues =
                    parameterType === VirtualParameterTypeEnum.category ||
                    parameterType === VirtualParameterTypeEnum.geolocation;
                  const values = selectValues ? [
                    ...new Set([
                      ...(getFilterValues?.(filter.key, comparisonYears) ?? []),
                      ...(filter.value ? [filter.value] : []),
                    ]),
                  ] : [];
                  const typeLabel = parameterTypeLabels[
                    VirtualParameterTypeEnum[parameterType] as keyof typeof parameterTypeLabels
                  ];
                  const conditionId = `${formId}-filter-${index}`;
                  const SelectedOperationIcon = operatorPresentation[filter.operator].icon;
                  const { fieldErrors, success } = filterValidations[index];
                  const isBetween = filter.operator === 'between';
                  const valueError = fieldErrors.value;
                  const endValueError = isBetween ? fieldErrors.secondValue : undefined;
                  const valueLabel =
                    parameterTypeName.toLowerCase() === 'boolean'
                      ? filter.value === 'true'
                        ? labels.boolTrue
                        : filter.value === 'false'
                          ? labels.boolFalse
                          : ''
                      : filter.value;
                  const summary = isEmptyFilterOperator(filter.operator)
                    ? labels.operators[filter.operator]
                    : valueLabel
                      ? `${labels.operators[filter.operator]} ${valueLabel}${filter.operator === 'between' ? ` - ${filter.secondValue ?? ''}` : ''}`
                      : labels.filterValueUndefined;
                  return (
                    <ExpandableListItem
                      key={`${filter.key}-${index}`}
                      id={conditionId}
                      title={parameterName}
                      iconStatus={success ? 'active' : 'error'}
                      icon={
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-flex" aria-label={typeLabel}>
                              <ParameterTypeIcon
                                className="size-4"
                                aria-hidden="true"
                              />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>{typeLabel}</TooltipContent>
                        </Tooltip>
                      }
                      description={
                        <span className="inline-flex items-center gap-1 break-words text-xs text-muted-foreground">
                          {!isEmptyFilterOperator(filter.operator) && !valueLabel && (
                            <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {summary}
                        </span>
                      }
                      expanded={expandedFilterIndex === index}
                      onExpandedChange={(expanded) =>
                        setExpandedFilterIndex(expanded ? index : null)
                      }
                      actions={
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                onFiltersChange(
                                  filters.filter((_, itemIndex) => itemIndex !== index)
                                );
                                setExpandedFilterIndex((current) =>
                                  current === index
                                    ? null
                                    : current !== null && current > index
                                      ? current - 1
                                      : current
                                );
                              }}
                              aria-label={`${labels.remove} ${parameterName}`}
                              disabled={disabled}
                            >
                              <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{labels.remove}</TooltipContent>
                        </Tooltip>
                      }
                    >
                      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(3.5rem,0.325fr)_minmax(0,2fr)]">
                        <div className="space-y-1.5">
                          <Label htmlFor={`${conditionId}-field`}>{labels.filterBy}</Label>
                          <Select
                            value={filter.key}
                            onValueChange={(value) =>
                              updateFilter(index, {
                                key: value,
                                operator: getContextOperators(
                                  filterParameters.find((item) => item.key === value)?.type ??
                                    'text'
                                )[0],
                                value: '',
                                secondValue: undefined,
                              })
                            }
                            disabled={disabled || !parameter}
                          >
                            <SelectTrigger
                              id={`${conditionId}-field`}
                              className="w-full"
                              aria-invalid={Boolean(fieldErrors.key)}
                              aria-describedby={
                                fieldErrors.key ? `${conditionId}-field-error` : undefined
                              }
                            >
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
                          <AnimatedError
                            id={`${conditionId}-field-error`}
                            message={fieldErrors.key}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor={`${conditionId}-operator`}>
                            {labels.filterOperatorLabel}
                          </Label>
                          <Select
                            value={filter.operator}
                            onValueChange={(operator: ReportFilterOperator) =>
                              updateFilter(index, {
                                operator,
                                value: isEmptyFilterOperator(operator) ? '' : filter.value,
                                secondValue: undefined,
                              })
                            }
                            disabled={disabled || !parameter}
                          >
                            <SelectTrigger
                              id={`${conditionId}-operator`}
                              className="relative w-full px-2 [&>[data-slot=select-value]]:absolute [&>[data-slot=select-value]]:left-1/2 [&>[data-slot=select-value]]:-translate-x-1/2 [&>svg:last-child]:ml-auto"
                              aria-label={`${labels.filterOperatorLabel}: ${labels.operators[filter.operator]}`}
                              aria-invalid={Boolean(fieldErrors.operator)}
                              aria-describedby={
                                fieldErrors.operator ? `${conditionId}-operator-error` : undefined
                              }
                            >
                              <SelectValue>
                                {filter.operator === 'notContains' ? (
                                  <span className="relative inline-flex size-4" aria-hidden="true">
                                    <SquareDashed className="absolute inset-0 size-4" />
                                    <X className="absolute inset-[4px] size-2 stroke-[3]" />
                                  </span>
                                ) : SelectedOperationIcon ? (
                                  <SelectedOperationIcon className="size-4" aria-hidden="true" />
                                ) : (
                                  <span className="inline-flex size-4 items-center justify-center text-base" aria-hidden="true">
                                    {operatorPresentation[filter.operator].symbol}
                                  </span>
                                )}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              {operators.map((operator) => {
                                const OperationIcon = operatorPresentation[operator].icon;
                                return (
                                  <SelectItem key={operator} value={operator}>
                                    <span className="inline-flex min-w-0 items-center gap-2">
                                      {operator === 'notContains' ? (
                                        <span
                                          className="relative inline-flex size-4"
                                          aria-hidden="true"
                                        >
                                          <SquareDashed className="absolute inset-0 size-4" />
                                          <X className="absolute inset-[4px] size-2 stroke-[3]" />
                                        </span>
                                      ) : OperationIcon ? (
                                        <OperationIcon className="size-4" aria-hidden="true" />
                                      ) : (
                                        <span
                                          className="inline-flex size-4 items-center justify-center text-base"
                                          aria-hidden="true"
                                        >
                                          {operatorPresentation[operator].symbol}
                                        </span>
                                      )}
                                      <span>{labels.operators[operator]}</span>
                                    </span>
                                  </SelectItem>
                                );
                              })}
                            </SelectContent>
                          </Select>
                          <AnimatedError
                            id={`${conditionId}-operator-error`}
                            message={fieldErrors.operator}
                          />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <div
                            className={
                              isBetween ? 'grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2' : ''
                            }
                          >
                            <div className="min-w-0 space-y-1.5">
                              <Label htmlFor={`${conditionId}-value`}>
                                {isBetween ? labels.filterValueStartLabel : labels.filterValueLabel}
                              </Label>
                              {selectValues ? (
                                <Select
                                  value={filter.value}
                                  onValueChange={(value) => updateFilter(index, { value })}
                                  disabled={
                                    disabled ||
                                    !parameter ||
                                    isEmptyFilterOperator(filter.operator) ||
                                    !values.length
                                  }
                                >
                                  <SelectTrigger
                                    id={`${conditionId}-value`}
                                    className="w-full"
                                    aria-label={`${labels.filterValuePlaceholder} ${parameterName}`}
                                    aria-invalid={Boolean(valueError)}
                                    aria-describedby={
                                      valueError ? `${conditionId}-value-error` : undefined
                                    }
                                  >
                                    <SelectValue placeholder={labels.filterValuePlaceholder} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {values.map((value) => (
                                      <SelectItem key={value} value={value}>
                                        {value}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              ) : parameterTypeName.toLowerCase() === 'boolean' ? (
                                <Select
                                  value={filter.value}
                                  onValueChange={(value) => updateFilter(index, { value })}
                                  disabled={
                                    disabled || !parameter || isEmptyFilterOperator(filter.operator)
                                  }
                                >
                                  <SelectTrigger
                                    id={`${conditionId}-value`}
                                    className="w-full"
                                    aria-label={`${labels.filterValuePlaceholder} ${parameterName}`}
                                    aria-invalid={Boolean(valueError)}
                                    aria-describedby={
                                      valueError ? `${conditionId}-value-error` : undefined
                                    }
                                  >
                                    <SelectValue placeholder={labels.filterValuePlaceholder} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="true">{labels.boolTrue}</SelectItem>
                                    <SelectItem value="false">{labels.boolFalse}</SelectItem>
                                  </SelectContent>
                                </Select>
                              ) : (
                                <Input
                                  id={`${conditionId}-value`}
                                  type={
                                    isNumericParameterType(parameterTypeName)
                                      ? 'number'
                                      : parameterTypeName === 'date'
                                        ? 'date'
                                        : 'text'
                                  }
                                  value={filter.value}
                                  onChange={(event) =>
                                    updateFilter(index, { value: event.target.value })
                                  }
                                  placeholder={`${labels.filterValuePlaceholder} ${parameterName}`}
                                  disabled={
                                    disabled || !parameter || isEmptyFilterOperator(filter.operator)
                                  }
                                  step={
                                    isNumericParameterType(parameterTypeName) ? 'any' : undefined
                                  }
                                  aria-label={
                                    isBetween
                                      ? labels.filterValueStartLabel
                                      : `${labels.filterValuePlaceholder} ${parameterName}`
                                  }
                                  aria-invalid={Boolean(valueError)}
                                  aria-describedby={
                                    valueError ? `${conditionId}-value-error` : undefined
                                  }
                                />
                              )}
                              <AnimatedError
                                id={`${conditionId}-value-error`}
                                message={valueError}
                                fallbackMessage={labels.filterValueUndefined}
                              />
                            </div>
                            {isBetween && (
                              <div className="min-w-0 space-y-1.5">
                                <Label htmlFor={`${conditionId}-upper`}>
                                  {labels.filterValueEndLabel}
                                </Label>
                                <Input
                                  id={`${conditionId}-upper`}
                                  type="number"
                                  value={filter.secondValue ?? ''}
                                  onChange={(event) =>
                                    updateFilter(index, { secondValue: event.target.value })
                                  }
                                  placeholder={labels.filterValueEndLabel}
                                  disabled={disabled || !parameter}
                                  step="any"
                                  aria-label={labels.filterValueEndLabel}
                                  aria-invalid={Boolean(endValueError)}
                                  aria-describedby={
                                    endValueError ? `${conditionId}-upper-error` : undefined
                                  }
                                />
                                <AnimatedError
                                  id={`${conditionId}-upper-error`}
                                  message={endValueError}
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </ExpandableListItem>
                  );
                })}
              </div>
            </ExpandableReportSection>
          )}
          {parameters.length > 0 && comparisonYears.length === 0 && (
            <ExpandableReportSection
              {...getSectionProps('grouping')}
                title={labels.groupingTitle}
                description={labels.groupingDescription}
                Icon={Layers3}
              iconStatus={getSectionStatus(groupBy.length > 0, hasInvalidGroups)}
            >
              {groupingDisabledByPivot && (
                <p className="text-sm text-muted-foreground" role="status">
                  {labels.groupingDisabledByPivot}
                </p>
              )}
              {pivot.key && !groupingDisabledByPivot && (
                <p className="text-sm text-muted-foreground">{labels.groupingPivotDimension}</p>
              )}
              <div className="space-y-2">
                <SearchableFieldAddControl
                  ariaLabel={labels.groupBy}
                  addLabel={labels.addGrouping}
                  options={availableGroups}
                  onAdd={addGroup}
                  disabled={disabled || groupingDisabledByPivot}
                />
                {groupBy.map((group, index) => {
                  const name =
                    parameters.find((parameter) => parameter.key === group.key)?.name ?? group.key;
                  const actions = [
                    {
                      Icon: ArrowUp,
                      label: labels.moveGroupingUp,
                      disabled: index === 0,
                      onClick: () => moveGroup(index, -1),
                    },
                    {
                      Icon: ArrowDown,
                      label: labels.moveGroupingDown,
                      disabled: index === groupBy.length - 1,
                      onClick: () => moveGroup(index, 1),
                    },
                    {
                      Icon: Trash2,
                      label: labels.remove,
                      disabled: false,
                      onClick: () =>
                        onGroupByChange(groupBy.filter((_, itemIndex) => itemIndex !== index)),
                    },
                  ];
                  return (
                    <ExpandableListItem
                      key={`${group.key}-${index}`}
                      id={`${formId}-group-${index}`}
                      title={name}
                      expandable={false}
                      iconStatus={getSectionStatus(true, !parameters.some((parameter) => parameter.key === group.key))}
                      icon={
                        <span
                          className="text-sm tabular-nums"
                          aria-label={`${labels.groupingLevel} ${index + 1}`}
                        >
                          {index + 1}
                        </span>
                      }
                      actions={actions.map(({ Icon, label, disabled: actionDisabled, onClick }) => (
                        <Tooltip key={label}>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={onClick}
                              aria-label={`${label} ${name}`}
                              disabled={disabled || groupingDisabledByPivot || actionDisabled}
                            >
                              <Icon
                                className={`size-4 ${Icon === Trash2 ? 'text-destructive' : ''}`}
                                aria-hidden="true"
                              />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{label}</TooltipContent>
                        </Tooltip>
                      ))}
                    />
                  );
                })}
              </div>
            </ExpandableReportSection>
          )}
          <ExpandableReportSection
              {...getSectionProps('ranking')}
                title={presentationTexts.rankingTitle}
                description={presentationTexts.rankingDescription}
                Icon={ListOrdered}
              iconStatus={getSectionStatus(ranking.mode !== 'none', !rankingValidation.success || !rankingFieldValid)}
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor={`${formId}-ranking-mode`}>{presentationTexts.rankingMode}</Label>
                  <Select
                    value={ranking.mode}
                    disabled={disabled || !onRankingChange}
                    onValueChange={(mode: ReportRanking['mode']) =>
                      onRankingChange?.({ ...ranking, mode })
                    }
                  >
                    <SelectTrigger id={`${formId}-ranking-mode`}>
                      <SelectValue>
                        {ranking.mode === 'top' ? (
                          <span className="inline-flex items-center gap-2">
                            <ArrowUp className="size-4" aria-hidden="true" />
                            {presentationTexts.rankingTop}
                          </span>
                        ) : ranking.mode === 'bottom' ? (
                          <span className="inline-flex items-center gap-2">
                            <ArrowDown className="size-4" aria-hidden="true" />
                            {presentationTexts.rankingBottom}
                          </span>
                        ) : (
                          <span>{presentationTexts.rankingNone}</span>
                        )}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{presentationTexts.rankingNone}</SelectItem>
                      <SelectItem value="top">
                        <span className="inline-flex items-center gap-2">
                          <ArrowUp className="size-4" aria-hidden="true" />
                          {presentationTexts.rankingTop}
                        </span>
                      </SelectItem>
                      <SelectItem value="bottom">
                        <span className="inline-flex items-center gap-2">
                          <ArrowDown className="size-4" aria-hidden="true" />
                          {presentationTexts.rankingBottom}
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${formId}-ranking-key`}>{presentationTexts.rankingBy}</Label>
                  <Select
                    value={ranking.key}
                    disabled={
                      disabled ||
                      !onRankingChange ||
                      ranking.mode === 'none' ||
                      numericParameters.length === 0
                    }
                    onValueChange={(key) => onRankingChange?.({ ...ranking, key })}
                  >
                    <SelectTrigger
                      id={`${formId}-ranking-key`}
                      aria-invalid={Boolean(rankingErrors.key)}
                      aria-describedby={
                        rankingErrors.key ? `${formId}-ranking-key-error` : undefined
                      }
                    >
                      <SelectValue placeholder={presentationTexts.rankingBy} />
                    </SelectTrigger>
                    <SelectContent>
                      {numericParameters.map((parameter) => (
                        <SelectItem key={parameter.key} value={parameter.key}>
                          {parameter.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <AnimatedError
                    id={`${formId}-ranking-key-error`}
                    message={rankingErrors.key}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`${formId}-ranking-count`}>
                    {presentationTexts.rankingCount}
                  </Label>
                  <Input
                    id={`${formId}-ranking-count`}
                    type="number"
                    min={1}
                    step={1}
                    value={Number.isFinite(ranking.count) ? ranking.count : ''}
                    disabled={disabled || !onRankingChange || ranking.mode === 'none'}
                    onChange={(event) =>
                      onRankingChange?.({
                        ...ranking,
                        count: event.target.value === '' ? NaN : Number(event.target.value),
                      })
                    }
                    aria-invalid={Boolean(rankingErrors.count)}
                    aria-describedby={
                      rankingErrors.count ? `${formId}-ranking-count-error` : undefined
                    }
                  />
                  <AnimatedError
                    id={`${formId}-ranking-count-error`}
                    message={rankingErrors.count}
                  />
                </div>
              </div>
          </ExpandableReportSection>
          {(pivotOptions.length > 0 || pivot.key) && comparisonYears.length === 0 && (
            <ExpandableReportSection
              {...getSectionProps('pivot')}
                title={labels.pivotBy}
                description={labels.pivotDescription}
                Icon={Columns3}
              iconStatus={getSectionStatus(Boolean(pivot.key), !pivotValid)}
            >
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor={`${formId}-pivot-column`}>{labels.pivotBy}</Label>
                  <Select
                    value={pivot.key || '__none__'}
                    disabled={disabled}
                    onValueChange={(key) =>
                      onPivotChange({ ...pivot, key: key === '__none__' ? '' : key })
                    }
                  >
                    <SelectTrigger id={`${formId}-pivot-column`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">{labels.pivotNone}</SelectItem>
                      {pivotOptions.map((parameter) => (
                        <SelectItem key={parameter.key} value={parameter.key}>
                          {parameter.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor={`${formId}-pivot-operation`}>{labels.pivotAggregation}</Label>
                      <Select
                        value={pivot.aggregation}
                        disabled={disabled || !pivot.key}
                        onValueChange={() => onPivotChange({ ...pivot, aggregation: 'sum' })}
                      >
                        <SelectTrigger id={`${formId}-pivot-operation`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="sum"><StatItem icon={Sigma}>{labels.pivotAggregations.sum}</StatItem></SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <Label htmlFor={`${formId}-pivot-rows`}>{labels.pivotRowMode}</Label>
                      <Select
                        value={pivot.rowMode}
                        disabled={disabled || !pivot.key}
                        onValueChange={(rowMode: 'detail' | 'columnTotals') =>
                          onPivotChange({ ...pivot, rowMode })
                        }
                      >
                        <SelectTrigger id={`${formId}-pivot-rows`} className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="detail">{labels.pivotRowModes.detail}</SelectItem>
                          <SelectItem value="columnTotals">
                            {labels.pivotRowModes.columnTotals}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
              </div>
            </ExpandableReportSection>
          )}
          {onHiddenColumnKeysChange && columnOptions.length > 0 && (
            <ExpandableReportSection
              {...getSectionProps('columns')}
                title={presentationTexts.columnVisibility}
                description={presentationTexts.columnVisibilityDescription}
                Icon={Eye}
              iconStatus={getSectionStatus(columnOptions.length > 0, !columnValidation.success)}
            >
              <SelectionChecklist
                ariaLabel={presentationTexts.columnVisibility}
                options={columnOptions.map((column) => ({
                  value: column.key,
                  label: column.label,
                }))}
                selectedValues={columnOptions
                  .filter((column) => !hiddenColumnKeys.includes(column.key))
                  .map((column) => column.key)}
                onSelectionChange={(visibleKeys) => {
                  const visibleKeySet = new Set(visibleKeys);
                  const currentColumnKeys = new Set(columnOptions.map((column) => column.key));
                  onHiddenColumnKeysChange([
                    ...hiddenColumnKeys.filter((key) => !currentColumnKeys.has(key)),
                    ...columnOptions
                      .filter((column) => !visibleKeySet.has(column.key))
                      .map((column) => column.key),
                  ]);
                }}
                selectAllLabel={labels.comparisonYearsSelectAll}
                clearLabel={labels.comparisonYearsClear}
                searchLabel={labels.selectionSearchLabel}
                searchPlaceholder={labels.columnVisibilitySearchPlaceholder}
                noSearchResultsLabel={labels.selectionSearchNoResults}
                clearSearchLabel={labels.selectionSearchClearLabel}
                disabled={disabled}
                minimumSelectionCount={1}
                maxColumns={3}
              />
              {!columnValidation.success && (
                <p className="hint-error-text" role="alert">
                  {presentationTexts.filterValidation.columnsRequired}
                </p>
              )}
            </ExpandableReportSection>
          )}
        </div>
      </SearchableListModalContent>
    </Dialog>
  );
}

// Entre el momento de teclear una fecha y el de pedir los años al servidor se espera un poco.
const COMPARISON_YEARS_DEBOUNCE_MS = 400;

type DraftPatch = Partial<ReportAdvancedFiltersValue>;

// La comparación solo existe para rangos dentro del año actual: si el borrador sale de ahí, las
// selecciones de años dejan de tener sentido y se descartan (si no, «Aplicar» quedaría bloqueado).
const patchDraft = (
  current: ReportAdvancedFiltersValue,
  patch: DraftPatch
): ReportAdvancedFiltersValue => {
  const next = { ...current, ...patch };
  return isCurrentYearDateRange(next.startDateInput, next.endDateInput)
    ? next
    : { ...next, comparisonYears: [] };
};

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
  const [hasOpened, setHasOpened] = useState(false);
  const [draft, setDraft] = useState(value);
  const [fetchedYears, setFetchedYears] = useState<{ key: string; years: number[] } | null>(null);
  const { getColumns, columns: appliedColumns } = modalProps;
  const columns = useMemo(
    () =>
      open
        ? (getColumns?.(draft.groupBy, draft.pivot, draft.comparisonYears) ?? appliedColumns)
        : appliedColumns,
    [open, getColumns, appliedColumns, draft.groupBy, draft.pivot, draft.comparisonYears]
  );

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
            onClick={() => {
              setHasOpened(true);
              setOpen(true);
            }}
            disabled={modalProps.disabled}
            aria-label={triggerLabel}
          />
        </TooltipTrigger>
        <TooltipContent side="top">{triggerLabel}</TooltipContent>
      </Tooltip>
      {hasOpened && <ReportAdvancedFiltersModal
        dateFilters={modalProps.dateFilters}
        parameters={modalProps.parameters}
        pivotOptions={modalProps.pivotOptions}
        pivot={draft.pivot}
        onPivotChange={(pivot) =>
          setDraft((current) => ({
            ...current,
            pivot,
            groupBy: current.groupBy.filter((group) => group.key !== pivot.key),
          }))
        }
        ranking={draft.ranking ?? DEFAULT_REPORT_RANKING}
        onRankingChange={(ranking) => setDraft((current) => ({ ...current, ranking }))}
        columns={columns}
        hiddenColumnKeys={draft.hiddenColumnKeys ?? []}
        onHiddenColumnKeysChange={(hiddenColumnKeys) =>
          setDraft((current) => ({ ...current, hiddenColumnKeys }))
        }
        getFilterParameters={modalProps.getFilterParameters}
        getFilterValues={modalProps.getFilterValues}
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
        onApply={(groups) => {
          const filterParameters =
            modalProps.getFilterParameters?.(draft.comparisonYears) ?? modalProps.parameters;
          const filters = draft.filters.filter((filter) =>
            filterParameters.some((parameter) => parameter.key === filter.key)
          );
          const ranking = buildReportRankingSchema().safeParse(
            draft.ranking ?? DEFAULT_REPORT_RANKING
          );
          if (
            (!modalProps.dateFilters.length ||
              validateReportDateRange(draft.startDateInput, draft.endDateInput).success) &&
            ranking.success &&
            validateReportVisibleColumns(draft.hiddenColumnKeys ?? [], columns ?? []).success &&
            (!draft.comparisonYears.length ||
              isCurrentYearDateRange(draft.startDateInput, draft.endDateInput)) &&
            filters.every(
              (filter) =>
                validateReportFilter(
                  filter,
                  filterParameters.find((parameter) => parameter.key === filter.key)?.type
                ).success
            )
          ) {
            onApply({
              ...draft,
              ranking: ranking.data,
              filters,
              groupBy: draft.comparisonYears.length
                ? []
                : groups.filter((group) => group.key !== draft.pivot.key),
              pivot: draft.comparisonYears.length ? { ...draft.pivot, key: '' } : draft.pivot,
            });
            setOpen(false);
          }
        }}
        startDateInput={draft.startDateInput}
        endDateInput={draft.endDateInput}
        datePreset={draft.datePreset}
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
            patchDraft(current, { startDateInput, datePreset: '', customPeriodActive: true })
          )
        }
        onEndDateChange={(endDateInput) =>
          setDraft((current) =>
            patchDraft(current, { endDateInput, datePreset: '', customPeriodActive: true })
          )
        }
        onGroupByChange={(groupBy) => setDraft((current) => ({ ...current, groupBy }))}
        onFiltersChange={(filters) => setDraft((current) => ({ ...current, filters }))}
      />}
    </>
  );
}
