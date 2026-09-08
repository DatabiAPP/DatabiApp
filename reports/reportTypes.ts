import type mongoose from 'mongoose';
import type { IExternalDb } from '@ikxvxn/databi-sharedtypes';

export interface ReportContext {
  companyId: string;
  externalDb: IExternalDb;
  tenantConnection: mongoose.Connection;
  lang?: string;
}

export interface ReportExecutionResult<TRow = unknown, TSummary = unknown> {
  report: string;
  filters: Record<string, unknown>;
  data: TRow[];
  summary?: TSummary;
}

export interface ReportFilterDefinition {
  key: string;
  type: 'date' | 'text' | 'number' | 'boolean';
  required?: boolean;
}

export interface ReportDefinition {
  key: string;
  label: string;
  filters: ReportFilterDefinition[];
}

export interface ReportStrategy<
  TFilters extends Record<string, unknown>,
  TRow,
  TSummary = unknown
> {
  readonly definition: ReportDefinition;
  validateFilters(filters: Record<string, unknown>, lang?: string): TFilters;
  execute(
    filters: TFilters,
    context: ReportContext
  ): Promise<ReportExecutionResult<TRow, TSummary>>;
}
