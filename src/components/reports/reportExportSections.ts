import type { ReportComparisonResponse, ReportSummary } from '@/api/reportServices';
import type { ReportExportSection } from '@/components/reports/export';
import { buildSummaryRows } from '@/components/reports/reportViewUtils';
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
  comparisonOnly = false
): ReportExportSection[] {
  const summaryRows = buildSummaryRows(reportColumns, summary);
  const exportColumns = reportColumns
    .filter((column) => column.key !== 'rowType')
    .map(({ key, label, exportFormat }) => ({ key, label, format: exportFormat }));
  const formattedColumns = reportColumns.filter((column) => column.exportValue);
  const exportRows = [...summaryRows, ...rows].map((row) => {
    if (formattedColumns.length === 0) return row;
    const formattedRow = { ...row };
    formattedColumns.forEach((column) => {
      if (column.exportValue) {
        formattedRow[column.key] = column.exportValue(row[column.key], row);
      }
    });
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
            rows: comparison.data.map((row) =>
              Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'filterValues'))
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
