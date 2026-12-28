import type { LogicalRuleCompileContext } from '../utils/logicalRuleCompiler.js';
import type mongoose from 'mongoose';
import type { CompanyAdvancedSettings } from '../services/companyAdvancedSettingsService.js';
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
  reportDataRevision?: number;
  externalDb: IExternalDb;
  externalDbs: IExternalDb[];
  tenantConnection: mongoose.Connection;
  companySettings?: CompanyAdvancedSettings;
  lang?: string;
}

export type ReportSourceScope = 'singleSource' | 'companyOriginSources';

export type ReportCurrencyFilter = string;

export interface ReportStrategy<
  TFilters extends Record<string, unknown>,
  TRow,
  TSummary = unknown
> {
  readonly definition: ServerReportDefinition;
  readonly sourceScope?: ReportSourceScope;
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

export interface ReportProvider {
  getReportStrategy(
    reportKey: string,
    lang?: string
  ): ReportStrategy<Record<string, unknown>, unknown>;
  getReportCatalog(lang?: string): ServerReportDefinition[];
  getReportCatalogForTables(
    tableNames: Iterable<string>,
    lang?: string,
    selectedTableNames?: Iterable<string>
  ): ServerReportDefinition[];
  getCatalogEnrichmentTables?(reports: ServerReportDefinition[]): string[];
  enrichReportCatalog?(
    reports: ServerReportDefinition[],
    externalDb: IExternalDb,
    virtualParameters: Array<{
      name: string;
      tableName: string;
      parameterType?: string;
      populationMethod?: string;
      expression?: string;
    }>,
    lang?: string
  ): Promise<ServerReportDefinition[]>;
}

export interface BillingSourceFields {
  date: string;
  currencyName: string;
  currencyId: string;
  amountCompilation?: Pick<LogicalRuleCompileContext,
    'numericType' | 'resolveInput' | 'resolveCalculatedInput'>;
}

export interface HomeCurrencyAmountValuation {
  value: unknown;
  failureReason: unknown;
}

export type HomeCurrencyAmountValuator = (
  tableName: string,
  amountExpression: unknown,
  currencyExpression: unknown,
  nativeAmountField?: string,
  context?: {
    baseCurrency: 'CRC' | 'USD' | 'EUR';
    sourceHomeCurrency?: 'CRC' | 'USD' | 'EUR';
    currencyWasLinked?: unknown;
  },
  options?: {
    rateExpression?: unknown;
    allowNativeTotal?: boolean;
  }
) => HomeCurrencyAmountValuation;
