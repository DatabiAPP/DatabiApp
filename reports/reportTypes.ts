import type mongoose from 'mongoose';
import type {
  IExternalDb,
  ReportColumnDefinition,
  ReportDefinition as SharedReportDefinition,
  ReportFilterDefinition,
  ReportParameterDefinition,
} from '@ikxvxn/databi-sharedtypes';

export interface ServerReportColumnDefinition extends ReportColumnDefinition {
  pivotable?: boolean;
}

export interface ServerReportParameterDefinition extends ReportParameterDefinition {
  pivotable?: boolean;
}

export type ServerReportDefinition = Omit<
  SharedReportDefinition,
  'columns' | 'parameters'
> & {
  parameterTables?: string[];
  columns?: ServerReportColumnDefinition[];
  parameters?: ServerReportParameterDefinition[];
};

export interface ReportContext {
  companyId: string;
  externalDb: IExternalDb;
  externalDbs: IExternalDb[];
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

export type { SharedReportDefinition as ReportDefinition, ReportFilterDefinition };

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
