import type { ReportComparisonResponse, ReportSummary } from '@/api/reportServices';
import type { ReportExportSection } from '@/components/reports/export';
import { buildSummaryRow } from '@/components/reports/reportViewUtils';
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
  const summaryRow = buildSummaryRow(reportColumns, summary);

  return [
    {
      title: labels.title,
      columns: reportColumns.map(({ key, label }) => ({ key, label })),
      rows: summaryRow ? [summaryRow, ...rows] : rows,
    },
    ...(comparison?.data.length && comparisonColumns.length
      ? [
          {
            title: labels.comparison,
            columns: comparisonColumns.map(({ key, label }) => ({ key, label })),
            rows: comparison.data,
            kind: 'comparison' as const,
          },
        ]
      : []),
  ];
}
