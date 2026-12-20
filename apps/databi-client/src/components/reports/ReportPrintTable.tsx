import type { ReportSummary } from '@/api/reportServices';
import { buildSummaryRows, getRowValue, type ReportTotalKind } from '@/components/reports/reportViewUtils';
import type { TableColumn } from '@/types/tableViewer';
import { toSentenceCase } from '@/lib/utils';

interface ReportPrintTableProps {
  columns: TableColumn[];
  rows: Record<string, unknown>[];
  summary: ReportSummary | null;
  visibleTotals?: readonly ReportTotalKind[];
  boolLabels: { true: string; false: string };
}

function formatValue(
  value: unknown,
  boolLabels: { true: string; false: string }
): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? boolLabels.true : boolLabels.false;
  return String(value);
}

export default function ReportPrintTable({
  columns,
  rows,
  summary,
  visibleTotals,
  boolLabels,
}: ReportPrintTableProps) {
  const summaryRows = buildSummaryRows(columns, summary, visibleTotals);
  const firstNumericIndex = columns.findIndex((column) => column.type === 'number');
  const summarySpan = firstNumericIndex >= 0 ? firstNumericIndex : columns.length;

  return (
    <table className="report-print-table tabular-nums">
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.key}>{toSentenceCase(column.label)}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {summaryRows.map((row, rowIndex) => (
          <tr key={`summary-${rowIndex}`} className="report-print-summary">
            {columns.map((column, columnIndex) => {
              if (columnIndex < summarySpan) {
                if (columnIndex > 0) return null;
                const labelColumn =
                  columns.find(
                    (candidate) =>
                      candidate.key !== 'currency' &&
                      candidate.type !== 'number' &&
                      getRowValue(row, candidate.key) !== '-'
                  ) ?? columns[0];
                return (
                  <td key={column.key} colSpan={summarySpan}>
                    {formatValue(getRowValue(row, labelColumn?.key ?? column.key), boolLabels)}
                  </td>
                );
              }
              return (
                <td key={column.key} className={column.type === 'number' ? 'numeric' : ''}>
                  {column.render
                    ? column.render(getRowValue(row, column.key), row)
                    : formatValue(getRowValue(row, column.key), boolLabels)}
                </td>
              );
            })}
          </tr>
        ))}
        {rows.map((row, rowIndex) => (
          <tr key={`row-${rowIndex}`} className={row.rowType === 'subtotal' ? 'subtotal' : ''}>
            {columns.map((column) => (
              <td key={column.key} className={column.type === 'number' ? 'numeric' : ''}>
                {column.render
                  ? column.render(getRowValue(row, column.key), row)
                  : formatValue(getRowValue(row, column.key), boolLabels)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
