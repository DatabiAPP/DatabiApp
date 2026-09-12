import type mongoose from 'mongoose';
import type {
  IExternalDb,
  ReportDefinition,
  ReportFilterDefinition,
} from '@ikxvxn/databi-sharedtypes';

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

export type { ReportDefinition, ReportFilterDefinition };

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
