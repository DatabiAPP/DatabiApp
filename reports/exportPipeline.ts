import { getSnapshotFormatStrategy } from './snapshotRegistry.js';
import type { ReportDefinition } from './reportTypes.js';
import type { ReportExecutionResult } from './reportTypes.js';
import type { ReportArtifactFormat, SnapshotFile } from './snapshotTypes.js';
import type { ExportColumn } from './exportFormat.js';
import type { ReportAmountScale, ReportNumberFormat } from './reportNumberFormat.js';
import { getServerTexts } from '../i18n/index.js';
import type { ReportSummary } from './reportSummary.js';
import { isNumericParameterType, type ReportAliasDefinition } from '@ikxvxn/databi-sharedtypes';

export interface ReportExport {
  body: Buffer;
  contentType: string;
  fileName: string;
  extension: string;
}

function safeFilePart(value: string) {
  return (
    value
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '-')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'reporte'
  );
}

function buildSummaryExportRows(
  definition: ReportDefinition,
  summary: ReportSummary | undefined,
  columns: ExportColumn[],
  lang?: string
): Record<string, unknown>[] {
  if (!summary) return [];
  const texts = getServerTexts(lang);
  const exportColumnKeys = new Set(columns.map(column => column.key));
  const labelColumn = (definition.columns ?? []).find(
    column =>
      exportColumnKeys.has(column.key) &&
      column.key !== 'currency' &&
      !isNumericParameterType(column.type ?? '')
  );
  const buildRow = (
    values: Record<string, unknown>,
    currency?: string,
    label = currency ? `${summary.label} (${currency})` : summary.label
  ) => Object.fromEntries([
    ['rowType', 'summary'],
    ...(currency ? [['currency', currency] as const] : []),
    ...columns.map(column => [
      column.key,
      column.key === labelColumn?.key
        ? label
        : column.key === 'currency' && currency
          ? currency
          : values[column.key] ?? '-',
    ] as const),
  ]);
  const rows = summary.valuesByCurrency
    ? Object.entries(summary.valuesByCurrency).map(([currency, values]) => buildRow(values, currency))
    : [buildRow(summary.values)];
  const homeCurrency = summary.homeCurrency;
  if (!homeCurrency) return rows;

  const unavailable = texts.REPORT_HOME_CURRENCY_UNAVAILABLE;
  const values = Object.fromEntries(
    Object.entries(homeCurrency.values).map(([key, value]) => {
      const number = value === null ? Number.NaN : Number(value);
      return [key, Number.isFinite(number) ? number : unavailable];
    })
  );
  return [
    ...rows,
    buildRow(
      values,
      homeCurrency.currency,
      Object.keys(homeCurrency.reasons ?? {}).length
        ? texts.REPORT_HOME_CURRENCY_APPROXIMATE_FOR(homeCurrency.currency)
        : texts.REPORT_HOME_CURRENCY_SUMMARY_FOR(homeCurrency.currency)
    ),
  ];
}


export async function generateReportFile(
  definition: ReportDefinition,
  result: ReportExecutionResult,
  format: ReportArtifactFormat,
  visibleColumns?: string[],
  reportNameOverride?: string,
  lang?: string,
  columnsOverride?: ExportColumn[],
  sectionsOverride?: Array<{
    title: string;
    columns: ExportColumn[];
    rows: Record<string, unknown>[];
    kind?: 'table' | 'comparison';
  }>,
  numberFormat?: ReportNumberFormat,
  amountScale?: ReportAmountScale
): Promise<ReportExport> {
  const reportKey = definition.key;
  const texts = getServerTexts(lang);
  const columnLabels: Record<string, string> = texts.REPORT_COLUMN_LABELS;
  const reportAliases: Record<string, ReportAliasDefinition> = texts.REPORT_ALIASES;
  const definedColumns = definition.columns ?? [];
  const selected = visibleColumns?.length
    ? definedColumns.filter(column => visibleColumns.includes(column.key))
    : definedColumns;
  const columns: ExportColumn[] = (selected.length ? selected : definedColumns).map(column => ({
    key: column.key,
    label: column.label,
    ...(column.format
      ? { format: column.format }
      : isNumericParameterType(column.type ?? '')
        ? { format: 'currency' as const }
        : {}),
  }));
  const fallbackColumns =
    columns.length > 0
      ? columns
      : Object.keys((result.data[0] ?? {}) as Record<string, unknown>).map(key => ({
          key,
          label: columnLabels[key] ?? key,
        }));
  const strategy = getSnapshotFormatStrategy(format, lang);
  const reportName = reportNameOverride?.trim() || reportAliases[reportKey]?.name || definition.name;
  // Los alias dependen del reporte: "iva" también puede representar notas de crédito.
  const localizedColumns = columnsOverride?.length
    ? columnsOverride
    : fallbackColumns.map(column => ({
        ...column,
        label: reportAliases[reportKey]?.columns?.[column.key] ?? column.label,
      }));
  const defaultRows = [
    ...buildSummaryExportRows(
      definition,
      result.summary as ReportSummary | undefined,
      localizedColumns,
      lang
    ),
    ...(result.data as Record<string, unknown>[]),
  ];
  const generated: SnapshotFile = await strategy.generate({
    rows: defaultRows,
    columns: localizedColumns,
    fileName: `${safeFilePart(reportName)}.${strategy.format}`,
    reportName,
    filters: result.filters,
    numberFormat,
    amountScale,
    amountScaleLabel: amountScale && amountScale !== 'units'
      ? texts.REPORT_AMOUNT_SCALE[amountScale]
      : undefined,
    sections: sectionsOverride ?? [
      {
        title: reportName,
        columns: localizedColumns,
        rows: defaultRows,
      },
    ],
  });
  return {
    ...generated,
    fileName: `${safeFilePart(reportName)}.${generated.extension}`,
  };
}
