'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarDays, Clipboard, FileText, SearchX, Users } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TableState } from '@/components/tableState';
import { DataPagination } from '@/components/dataPagination';
import DataTable from '@/components/tableViewer/DataTable';
import { SearchInput } from '@/components/searchInput';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import {
  fetchReports,
  runInvoiceReport,
  type ClientReportDefinition,
  type ReportColumnDefinition,
  type ReportParameterDefinition,
} from '@/api/reportServices';
import type { ClientReportsResponse } from '@ikxvxn/databi-sharedtypes';
import { buildClientReportValidator } from '@/app/validators/clientReportValidation';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import type { TableColumn } from '@/types/tableViewer';

const ITEMS_PER_PAGE = 50;
function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function toBackendDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day}-${month}-${year}`;
}

function toDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return year && month && day ? `${day}/${month}/${year}` : '';
}

function toIsoDateFromDisplay(displayDate: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(displayDate);
  if (!match) return '';

  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    return '';
  }

  return `${year}-${month}-${day}`;
}

function getInitialDateRange(): { startDate: string; endDate: string } {
  const end = new Date();
  const start = new Date(end);
  start.setMonth(start.getMonth() - 6);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

export default function ClientReportsPage() {
  const dataSources = useAppSelector(selectNormalizedDataSources);
  const dataSourcesLoading = useAppSelector((state) => state.dataSources.loading);
  const locale = getLocaleTexts();
  const texts = locale.pages.clientReports;
  const { error, handleError, clearError } = useErrorHandler();
  const initialRange = useMemo(getInitialDateRange, []);

  const [reports, setReports] = useState<ClientReportDefinition[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [selectedReportKey, setSelectedReportKey] = useState('');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [startDateInput, setStartDateInput] = useState(toDisplayDate(initialRange.startDate));
  const [endDateInput, setEndDateInput] = useState(toDisplayDate(initialRange.endDate));
  const [groupBy, setGroupBy] = useState('');
  const [filterByKey, setFilterByKey] = useState('');
  const [filterByValue, setFilterByValue] = useState('');
  const [appliedFilterByKey, setAppliedFilterByKey] = useState('');
  const [appliedFilterByValue, setAppliedFilterByValue] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const [lastChangedDate, setLastChangedDate] = useState<'startDate' | 'endDate' | null>(null);
  const { searchQuery, setSearchQuery, debouncedSearch } = useDebouncedSearch('', 300);

  const selectedReport = useMemo(
    () => reports.find((report) => report.key === selectedReportKey),
    [reports, selectedReportKey]
  );
  const dateFilterKeys = useMemo(
    () =>
      new Set(
        selectedReport?.filters
          .filter((filter) => filter.type === 'date')
          .map((filter) => filter.key)
      ),
    [selectedReport]
  );
  const groupingOptions = selectedReport?.parameters ?? [];
  const filterOptions = selectedReport?.parameters ?? [];
  const selectedFilter = filterOptions.find((option) => option.key === filterByKey);
  const validator = useMemo(buildClientReportValidator, []);
  const currencyFormatter = useMemo(
    () => new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    []
  );
  const reportColumns = useMemo<TableColumn[]>(
    () =>
      (selectedReport?.columns ?? [])
        .filter((column: ReportColumnDefinition) => column.key !== 'groupValue')
        .map((column: ReportColumnDefinition) => ({
          key: column.key,
          label: column.label,
          type: column.type,
          render:
            column.type === 'number'
              ? (value: unknown) => currencyFormatter.format(Number(value))
              : undefined,
        })),
    [currencyFormatter, selectedReport]
  );

  useEffect(() => {
    if (!selectedSourceId) {
      setReports([]);
      setReportsLoading(false);
      return;
    }

    let cancelled = false;
    setReportsLoading(true);
    setReports([]);

    fetchReports(selectedSourceId)
      .then((catalog: ClientReportsResponse & { reports: ClientReportDefinition[] }) => {
        if (!cancelled) setReports(catalog.reports);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setReports([]);
          handleError(requestError);
        }
      })
      .finally(() => {
        if (!cancelled) setReportsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [handleError, selectedSourceId]);

  useEffect(() => {
    if (selectedSourceId && !dataSources.some((source) => source.id === selectedSourceId)) {
      setSelectedSourceId('');
      setSelectedReportKey('');
      setRows([]);
    }
  }, [dataSources, selectedSourceId]);

  useEffect(() => {
    if (!selectedReportKey || !selectedReport) return;

    const validation = validator.validate({
      sourceId: selectedSourceId,
      reportKey: selectedReportKey,
      startDate,
      endDate,
    });
    setFieldErrors(validation.fieldErrors);
    if (!validation.success) return;

    let cancelled = false;
    setLoading(true);
    setCurrentPage(1);
    clearError();

    const request = {
      externalDbId: selectedSourceId,
      filters: {
        startDate: toBackendDate(startDate),
        endDate: toBackendDate(endDate),
      },
      ...(groupBy ? { groupBy } : {}),
      ...(appliedFilterByKey && appliedFilterByValue.trim()
        ? { filterBy: { [appliedFilterByKey]: appliedFilterByValue.trim() } }
        : {}),
    };

    runInvoiceReport(selectedReport, request)
      .then((response) => {
        if (!cancelled) setRows(response.data);
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setRows([]);
          handleError(requestError);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    clearError,
    endDate,
    handleError,
    selectedReport,
    selectedReportKey,
    selectedSourceId,
    startDate,
    validator,
    groupBy,
    appliedFilterByKey,
    appliedFilterByValue,
  ]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = debouncedSearch.trim().toLowerCase();
    if (!normalizedSearch) return rows;

    return rows.filter((row) =>
      Object.values(row).some((value) => String(value).toLowerCase().includes(normalizedSearch))
    );
  }, [debouncedSearch, rows]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  const sortedRows = useMemo(() => {
    if (!sortState) return filteredRows;

    return [...filteredRows].sort((left, right) => {
      const leftValue = Number(left[sortState.key]);
      const rightValue = Number(right[sortState.key]);
      return sortState.direction === 'asc' ? leftValue - rightValue : rightValue - leftValue;
    });
  }, [filteredRows, sortState]);

  const totalPages = Math.ceil(sortedRows.length / ITEMS_PER_PAGE);
  const visibleRows = sortedRows.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );
  const hasDateError = Boolean(
    fieldErrors.startDate || fieldErrors.endDate || (startDate && endDate && startDate > endDate)
  );
  const invalidStartDate =
    Boolean(fieldErrors.startDate) || (hasDateError && lastChangedDate === 'startDate');
  const invalidEndDate =
    Boolean(fieldErrors.endDate) || (hasDateError && lastChangedDate === 'endDate');

  const reportLabels: Record<string, string> = {};

  const handleSourceChange = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    setSelectedReportKey('');
    setRows([]);
    setCurrentPage(1);
    setSortState(null);
    clearError();
  };

  const handleReportChange = (reportKey: string) => {
    setSelectedReportKey(reportKey);
    setGroupBy('');
    setFilterByKey('');
    setFilterByValue('');
    setAppliedFilterByKey('');
    setAppliedFilterByValue('');
    setCurrentPage(1);
    setSortState(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={texts.title} description={texts.description} Icon={Users} />

      <Card className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <ReportSelector
          dataSources={dataSources}
          selectedSourceId={selectedSourceId}
          selectedReportKey={selectedReportKey}
          reports={reports}
          reportLabels={reportLabels}
          labels={{
            ...texts,
            sourcePlaceholder:
              !dataSourcesLoading && dataSources.length === 0
                ? texts.noEligibleSources
                : texts.sourcePlaceholder,
          }}
          onSourceChange={handleSourceChange}
          onReportChange={handleReportChange}
          disabled={dataSourcesLoading || reportsLoading || dataSources.length === 0}
        />

        {(fieldErrors.sourceId || fieldErrors.reportKey) && (
          <p className="text-sm text-destructive">
            {fieldErrors.sourceId ?? fieldErrors.reportKey}
          </p>
        )}

        <SubseccionTitleGroup title={texts.selectFilters} ordinal={3} />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,4fr)]">
          {dateFilterKeys.has('startDate') && (
            <div className="space-y-2">
              <Label htmlFor="client-report-start-date">{texts.startDate}</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="client-report-start-date"
                  type="text"
                  inputMode="numeric"
                  placeholder="DD/MM/YYYY"
                  value={startDateInput}
                  onChange={(event) => {
                    setLastChangedDate('startDate');
                    const value = event.target.value;
                    setStartDateInput(value);
                    setStartDate(toIsoDateFromDisplay(value));
                  }}
                  disabled={!selectedSourceId || !selectedReportKey || loading}
                  className="pl-9"
                  aria-invalid={invalidStartDate}
                />
              </div>
            </div>
          )}
          {dateFilterKeys.has('endDate') && (
            <div className="space-y-2">
              <Label htmlFor="client-report-end-date">{texts.endDate}</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="client-report-end-date"
                  type="text"
                  inputMode="numeric"
                  placeholder="DD/MM/YYYY"
                  value={endDateInput}
                  onChange={(event) => {
                    setLastChangedDate('endDate');
                    const value = event.target.value;
                    setEndDateInput(value);
                    setEndDate(toIsoDateFromDisplay(value));
                  }}
                  disabled={!selectedSourceId || !selectedReportKey || loading}
                  className="pl-9"
                  aria-invalid={invalidEndDate}
                />
              </div>
            </div>
          )}
          {groupingOptions.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="client-report-group-by">Agrupar por</Label>
              <Select
                value={groupBy || undefined}
                onValueChange={(value) => {
                  setGroupBy(value === '__none__' ? '' : value);
                  setCurrentPage(1);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
              >
                <SelectTrigger id="client-report-group-by">
                  <SelectValue placeholder="Sin agrupación" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sin agrupación</SelectItem>
                  {groupingOptions.map((option: ReportParameterDefinition) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {filterOptions.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="client-report-filter-by">Filtrar por</Label>
              <Select
                value={filterByKey || undefined}
                onValueChange={(value) => {
                  const nextFilterByKey = value === '__none__' ? '' : value;
                  setFilterByKey(nextFilterByKey);
                  setFilterByValue('');
                  setCurrentPage(1);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
              >
                <SelectTrigger id="client-report-filter-by">
                  <SelectValue placeholder="Sin filtro" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Sin filtro</SelectItem>
                  {filterOptions.map((option: ReportParameterDefinition) => (
                    <SelectItem key={option.key} value={option.key}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedFilter && (
                <Input
                  id="client-report-filter-value"
                  value={filterByValue}
                  onChange={(event) => setFilterByValue(event.target.value)}
                  onBlur={() => {
                    setAppliedFilterByKey(filterByKey);
                    setAppliedFilterByValue(filterByValue);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      setAppliedFilterByKey(filterByKey);
                      setAppliedFilterByValue(filterByValue);
                    }
                  }}
                  placeholder={`Valor de ${selectedFilter.name}`}
                  disabled={loading}
                />
              )}
            </div>
          )}
          <div className="space-y-2 md:col-span-2 lg:col-span-1">
            <Label htmlFor="client-report-search">{locale.common.search}</Label>
            <SearchInput
              id="client-report-search"
              placeholder={texts.searchPlaceholder}
              ariaLabel={locale.common.search}
              clearAriaLabel={locale.common.ariaLabels.clearSearch}
              value={searchQuery}
              onChange={setSearchQuery}
              disabled={loading || rows.length === 0}
              className="w-full"
            />
          </div>
        </div>

        <div
          className="flex min-h-0 flex-1 flex-col overflow-auto rounded-lg border"
          aria-live="polite"
        >
          {error ? (
            <TableState icon={<AlertCircle />} text={error} />
          ) : !selectedSourceId || !selectedReportKey ? (
            <TableState icon={<Clipboard />} text={texts.initialState} />
          ) : hasDateError ? (
            <TableState icon={<FileText />} text={texts.noResults} />
          ) : rows.length === 0 && !loading ? (
            <TableState icon={<FileText />} text={texts.noResults} />
          ) : filteredRows.length === 0 && !loading ? (
            <TableState icon={<SearchX />} text={texts.noResults} />
          ) : (
            <DataTable
              columns={reportColumns}
              data={visibleRows.map((row) => ({ ...row }))}
              loading={loading}
              loadingMode="spinner"
              emptyText={texts.noResults}
              loadingText={texts.loading}
              boolLabels={{
                true: locale.pages.dataViewer.boolTrue,
                false: locale.pages.dataViewer.boolFalse,
              }}
              skeletonRows={ITEMS_PER_PAGE}
              fillEmptyRows={false}
              fitContent
              stickyHeader
              enableSorting
              sortLabels={{
                ascending: locale.common.ariaLabels.sortAscending,
                descending: locale.common.ariaLabels.sortDescending,
                unsorted: locale.common.ariaLabels.sortUnsorted,
              }}
              sortState={sortState}
              onSortChange={(nextSortState) => {
                setSortState(nextSortState);
                setCurrentPage(1);
              }}
            />
          )}
        </div>

        {totalPages > 0 && (
          <DataPagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
            ariaLabel={texts.pagination.ariaLabel}
            previousText={locale.common.previous}
            nextText={locale.common.next}
            goToPageText={locale.common.ariaLabels.goToPage}
            disabled={loading}
          />
        )}
      </Card>
    </div>
  );
}
