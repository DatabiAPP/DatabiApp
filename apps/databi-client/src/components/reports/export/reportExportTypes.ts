import type { ReportExportValueFormat } from './reportExportFormat';

export interface ReportExportColumn {
  key: string;
  label: string;
  /** Si es una moneda, un número o un porcentaje: define cómo se escribe al exportar. */
  format?: ReportExportValueFormat;
}

export interface ReportExportSection {
  title: string;
  columns: ReportExportColumn[];
  rows: Record<string, unknown>[];
  kind?: 'table' | 'comparison';
}

export interface ReportExportOptions {
  fileName: string;
  sections: ReportExportSection[];
}

export function getExportValue(value: unknown): string | number | boolean {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}
