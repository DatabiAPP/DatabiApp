import type { ReportComparisonResponse, ReportSummary } from '@/api/reportServices';
import type { ReportExportSection } from '@/components/reports/export';
import { buildSummaryRows, filterReportTotalRows, type ReportTotalKind } from '@/components/reports/reportViewUtils';
import type { TableColumn } from '@/types/tableViewer';

interface ExportSectionLabels {
  title: string;
  comparison: string;
}

export function buildExportSections(
  rows: Record<string, unknown>[],
  summary: ReportSummary | null,
  comparison: ReportComparisonResponse | null,
  reportColumns: TableColumn[],
  comparisonColumns: TableColumn[],
  labels: ExportSectionLabels,
  comparisonOnly = false,
  visibleTotals?: readonly ReportTotalKind[]
): ReportExportSection[] {
  const summaryRows = buildSummaryRows(reportColumns, summary, visibleTotals);
  const exportColumns = reportColumns
    .filter((column) => column.key !== 'rowType')
    .map(({ key, label, exportFormat }) => ({ key, label, format: exportFormat }));
  const formattedColumns = reportColumns.filter((column) => column.exportValue);
  const exportRows = filterReportTotalRows([...summaryRows, ...rows], visibleTotals).map((row) => {
    const hasInternalMetadata =
      '_homeCurrency' in row || 'homeCurrencySummary' in row || '_summaryDescription' in row;
    if (formattedColumns.length === 0 && !hasInternalMetadata) return row;
    const formattedRow = { ...row };
    formattedColumns.forEach((column) => {
      if (column.exportValue) {
        formattedRow[column.key] = column.exportValue(row[column.key], row);
      }
    });
    if (row.homeCurrencySummary === true) {
      reportColumns.forEach((column) => {
        if (
          (column.exportFormat !== 'currency' && column.exportFormat !== 'number') ||
          typeof row[column.key] !== 'string'
        ) {
          return;
        }
        const value = Number(row[column.key]);
        if (Number.isFinite(value)) formattedRow[column.key] = value;
      });
    }
    delete formattedRow._homeCurrency;
    delete formattedRow.homeCurrencySummary;
    delete formattedRow._summaryDescription;
    return formattedRow;
  });

  const comparisonSections: ReportExportSection[] =
    comparison && comparisonColumns.length
      ? [
          {
            title: labels.comparison,
            columns: comparisonColumns.map(({ key, label, exportFormat }) => ({
              key,
              label,
              format: exportFormat,
            })),
            rows: filterReportTotalRows(comparison.data, visibleTotals).map((row) =>
              Object.fromEntries(
                Object.entries(row).filter(
                  ([key]) =>
                    key !== 'filterValues' &&
                    key !== '_homeCurrency' &&
                    key !== 'homeCurrencySummary' &&
                    key !== '_summaryDescription'
                )
              )
            ),
            kind: 'comparison' as const,
          },
        ]
      : [];

  // Al comparar con años anteriores solo se exporta la comparación, igual que en pantalla.
  if (comparisonOnly) return comparisonSections;

  return [
    {
      title: labels.title,
      columns: exportColumns,
      rows: exportRows,
    },
    ...comparisonSections,
  ];
}
