import type mongoose from 'mongoose';
import type {
  IExternalDb,
  ReportDefinition,
  ReportFilterDefinition,
} from '@ikxvxn/databi-sharedtypes';

export type ServerReportDefinition = ReportDefinition & {
  parameterTables?: string[];
  parameters?: Array<{ key: string; name: string; type: string; tableName: string }>;
  columns?: Array<{ key: string; label: string; type?: string }>;
};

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
  comparison?: ReportComparisonResult;
  comparisons?: Array<{ year: number; result: ReportComparisonResult }>;
  comparisonOptions?: { currentYear: number; availableYears: number[] };
}

export interface ReportComparisonRequest {
  enabled: boolean;
  offsetYears?: number;
  years?: number[];
}

export type ReportCurrencyFilter = string;

export interface ReportComparisonPeriod {
  key: string;
  startDate: string;
  endDate: string;
}

export interface ReportComparisonResult {
  periods: {
    current: ReportComparisonPeriod;
    previous: ReportComparisonPeriod;
  };
  data: Record<string, unknown>[];
}

export type { ReportDefinition, ReportFilterDefinition };

export interface ReportStrategy<
  TFilters extends Record<string, unknown>,
  TRow,
  TSummary = unknown
> {
  readonly definition: ServerReportDefinition;
  validateFilters(filters: Record<string, unknown>, lang?: string): TFilters;
  execute(
    filters: TFilters,
    context: ReportContext
  ): Promise<ReportExecutionResult<TRow, TSummary>>;
}
