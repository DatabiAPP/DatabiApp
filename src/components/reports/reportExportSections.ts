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
  labels: ExportSectionLabels
): ReportExportSection[] {
  const summaryRows = buildSummaryRows(reportColumns, summary);
  const exportColumns = reportColumns
    .filter((column) => column.key !== 'rowType')
    .map(({ key, label, exportFormat }) => ({ key, label, format: exportFormat }));

  return [
    {
      title: labels.title,
      columns: exportColumns,
      rows: [...summaryRows, ...rows],
    },
    ...(comparison?.data.length && comparisonColumns.length
      ? [
          {
            title: labels.comparison,
            columns: comparisonColumns.map(({ key, label, exportFormat }) => ({
              key,
              label,
              format: exportFormat,
            })),
            rows: comparison.data,
            kind: 'comparison' as const,
          },
        ]
      : []),
  ];
}
