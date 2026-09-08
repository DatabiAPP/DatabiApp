'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Clipboard,
  FileText,
  SearchX,
  Users,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TableState } from '@/components/tableState';
import { DataPagination } from '@/components/dataPagination';
import DataTable from '@/components/tableViewer/DataTable';
import { SearchInput } from '@/components/searchInput';
import { SectionHeader } from '@/components/sectionHeader';
import { SeccionTitleGroup, SubseccionTitleGroup } from '@/components/seccionTitleGroups';
import ReportSelector from '@/components/reports/ReportSelector';
import { clientReports } from '@/config/clientReportsSchema';
import { selectNormalizedDataSources } from '@/store/dataSourceSlice';
import { useAppSelector } from '@/hooks/useStore';
import { getLocaleTexts } from '@/i18n';
import { fetchInvoiceReport } from '@/api/reportServices';
import { CLIENT_REPORT_SOURCE_TABLE, type InvoiceReportRow } from '@ikxvxn/databi-sharedtypes';
import { buildClientReportValidator } from '@/app/validators/clientReportValidation';
import { useErrorHandler } from '@/hooks/useErrorHandler';
import { useDebouncedSearch } from '@/hooks/useDebouncedSearch';
import type { TableColumn } from '@/types/tableViewer';

const ITEMS_PER_PAGE = 50;
function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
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

  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [selectedReportKey, setSelectedReportKey] = useState('');
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | null>>({});
  const [rows, setRows] = useState<InvoiceReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortState, setSortState] = useState<{
    key: string;
    direction: 'asc' | 'desc';
  } | null>(null);
  const [lastChangedDate, setLastChangedDate] = useState<'startDate' | 'endDate' | null>(null);
  const { searchQuery, setSearchQuery, debouncedSearch } = useDebouncedSearch('', 300);

  const eligibleSources = useMemo(
    () =>
      dataSources.filter((source) =>
        source.tables?.some((table) => table.name === CLIENT_REPORT_SOURCE_TABLE)
      ),
    [dataSources]
  );
  const validator = useMemo(buildClientReportValidator, []);
  const currencyFormatter = useMemo(
    () => new Intl.NumberFormat('es-CR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    []
  );
  const reportColumns = useMemo<TableColumn[]>(
    () => [
      { key: 'customerName', label: texts.customer },
      {
        key: 'subtotal',
        label: texts.subtotal,
        type: 'number',
        render: (value) => currencyFormatter.format(Number(value)),
      },
      {
        key: 'iva',
        label: texts.iva,
        type: 'number',
        render: (value) => currencyFormatter.format(Number(value)),
      },
      {
        key: 'total',
        label: texts.total,
        type: 'number',
        render: (value) => currencyFormatter.format(Number(value)),
      },
    ],
    [currencyFormatter, texts.customer, texts.iva, texts.subtotal, texts.total]
  );

  useEffect(() => {
    if (selectedSourceId && !eligibleSources.some((source) => source.id === selectedSourceId)) {
      setSelectedSourceId('');
      setSelectedReportKey('');
      setRows([]);
    }
  }, [eligibleSources, selectedSourceId]);

  useEffect(() => {
    if (!selectedReportKey) return;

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

    fetchInvoiceReport({ startDate, endDate })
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
  }, [clearError, endDate, handleError, selectedReportKey, selectedSourceId, startDate, validator]);

  const filteredRows = useMemo(() => {
    const normalizedSearch = debouncedSearch.trim().toLowerCase();
    if (!normalizedSearch) return rows;

    return rows.filter((row) =>
      [row.customerName, row.subtotal, row.iva, row.total].some((value) =>
        String(value).toLowerCase().includes(normalizedSearch)
      )
    );
  }, [debouncedSearch, rows]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  const sortedRows = useMemo(() => {
    if (!sortState) return filteredRows;

    return [...filteredRows].sort((left, right) => {
      const leftValue = Number(left[sortState.key as keyof InvoiceReportRow]);
      const rightValue = Number(right[sortState.key as keyof InvoiceReportRow]);
      return sortState.direction === 'asc' ? leftValue - rightValue : rightValue - leftValue;
    });
  }, [filteredRows, sortState]);

  const totalPages = Math.ceil(sortedRows.length / ITEMS_PER_PAGE);
  const visibleRows = sortedRows.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );
  const hasDateError = Boolean(
    fieldErrors.startDate ||
      fieldErrors.endDate ||
      (startDate && endDate && startDate > endDate)
  );
  const invalidStartDate = Boolean(fieldErrors.startDate) ||
    (hasDateError && lastChangedDate === 'startDate');
  const invalidEndDate = Boolean(fieldErrors.endDate) ||
    (hasDateError && lastChangedDate === 'endDate');

  const reportLabels = { prueba: texts.reportName };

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
    setCurrentPage(1);
    setSortState(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <SeccionTitleGroup title={texts.title} description={texts.description} />

      <Card className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <SectionHeader title={texts.title} Icon={Users} />

        <ReportSelector
          dataSources={eligibleSources}
          selectedSourceId={selectedSourceId}
          selectedReportKey={selectedReportKey}
          reports={clientReports}
          reportLabels={reportLabels}
          labels={{
            ...texts,
            sourcePlaceholder:
              !dataSourcesLoading && eligibleSources.length === 0
                ? texts.noEligibleSources
                : texts.sourcePlaceholder,
          }}
          onSourceChange={handleSourceChange}
          onReportChange={handleReportChange}
          disabled={dataSourcesLoading || eligibleSources.length === 0}
        />

        {(fieldErrors.sourceId || fieldErrors.reportKey) && (
          <p className="text-sm text-destructive">
            {fieldErrors.sourceId ?? fieldErrors.reportKey}
          </p>
        )}

        <SubseccionTitleGroup title={texts.selectFilters} ordinal={3} />

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,4fr)]">
          <div className="space-y-2">
            <Label htmlFor="client-report-start-date">{texts.startDate}</Label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="client-report-start-date"
                type="date"
                value={startDate}
                onChange={(event) => {
                  setLastChangedDate('startDate');
                  setStartDate(event.target.value);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
                className="pl-9"
                aria-invalid={invalidStartDate}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="client-report-end-date">{texts.endDate}</Label>
            <div className="relative">
              <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="client-report-end-date"
                type="date"
                value={endDate}
                onChange={(event) => {
                  setLastChangedDate('endDate');
                  setEndDate(event.target.value);
                }}
                disabled={!selectedSourceId || !selectedReportKey || loading}
                className="pl-9"
                aria-invalid={invalidEndDate}
              />
            </div>
          </div>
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

        <div className="flex min-h-0 flex-1 flex-col overflow-auto rounded-lg border" aria-live="polite">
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