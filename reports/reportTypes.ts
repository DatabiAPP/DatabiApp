import type mongoose from 'mongoose';
import type {
  IExternalDb,
  ReportDefinition as ServerReportDefinition,
  ReportExecutionResult,
} from '@ikxvxn/databi-sharedtypes';

/** Contratos publicos compartidos; solo el contexto de ejecucion depende de Mongoose. */
export type {
  ReportColumnDefinition as ServerReportColumnDefinition,
  ReportParameterDefinition as ServerReportParameterDefinition,
  ReportDefinition as ServerReportDefinition,
  ReportDefinition,
  ReportFilterDefinition,
  ReportExecutionResult,
  ReportComparisonRequest,
  ReportComparisonPeriod,
  ReportComparisonResult,
} from '@ikxvxn/databi-sharedtypes';

export interface ReportContext {
  companyId: string;
  externalDb: IExternalDb;
  externalDbs: IExternalDb[];
  tenantConnection: mongoose.Connection;
  lang?: string;
}

export type ReportCurrencyFilter = string;

export interface ReportStrategy<
  TFilters extends Record<string, unknown>,
  TRow,
  TSummary = unknown
> {
  readonly definition: ServerReportDefinition;
  validateFilters(filters: Record<string, unknown>, lang?: string): TFilters;
  getAvailableComparisonYears?(
    filters: Record<string, unknown>,
    context: ReportContext
  ): Promise<number[]>;
  execute(
    filters: TFilters,
    context: ReportContext
  ): Promise<ReportExecutionResult<TRow, TSummary>>;
}
