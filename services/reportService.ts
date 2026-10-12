import { Types } from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import {
  getReportCatalog,
  getReportCatalogForTables,
  getReportStrategy,
} from '../reports/reportRegistry.js';
import { applyReportQuery } from '../reports/reportQuery.js';
import { buildComparisonResult } from '../reports/comparisonData.js';
import {
  getComparisonPeriod,
  getCurrentPeriod,
  hasDateRange,
  isCurrentYearDateRange,
  isReportComparisonRequested,
  getAvailableReportComparisonYears,
  withComparisonPeriod,
} from '../reports/reportComparison.js';
import type {
  ReportExecutionResult,
  ServerReportDefinition,
  ServerReportParameterDefinition,
} from '../reports/reportTypes.js';
import type {
  ClientReportsResponse,
  IExternalDb,
  ReportDefinition,
} from '@ikxvxn/databi-sharedtypes';
import {
  defaultTablesByExternalDb,
  getGeneralInfoSchema,
  getReportableParamNames,
  getTableAliasEntry,
  isPivotableParameterType,
} from '@ikxvxn/databi-sharedtypes';
import { resolveOriginKey } from '../utils/modelUtils.js';
import { User } from '../models/userModel.js';
import VirtualParamModel from '../models/virtualParamModel.js';

const customerReportColumnSourceFields: Record<string, string> = {
  name: 'FullName',
  contact: 'contact',
  phone: 'Phone',
  email: 'Email',
  balance: 'Balance',
  creditLimit: 'CreditLimit',
};

/** Resuelve etiquetas y expresiones de columnas desde los parametros y alias de sus fuentes. */
function applyReportColumnAliases(
  report: ServerReportDefinition,
  origin: ReturnType<typeof resolveOriginKey>
): ServerReportDefinition {
  if (report.key !== 'customer-list' || !report.columns) return report;

  const aliases = getTableAliasEntry(origin, 'Customer', 'es');
  return {
    ...report,
    columns: report.columns.map(column => ({
      ...column,
      label: aliases?.fields?.[customerReportColumnSourceFields[column.key] ?? ''] ?? column.label,
    })),
  };
}

async function enrichReportCatalog(
  reports: ServerReportDefinition[],
  externalDb: IExternalDb
): Promise<ServerReportDefinition[]> {
  const allTableNames = [...new Set(reports.flatMap(report => report.parameterTables ?? []))];
  const virtualParameters = allTableNames.length
    ? await VirtualParamModel.find({
        externalDbId: String(externalDb._id),
        tableName: { $in: allTableNames },
        status: { $ne: 'deleting' },
      })
        .select('name parameterType tableName')
        .lean()
        .exec()
    : [];
  const enriched = await Promise.all(
    reports.map(async report => {
      const tableNames = report.parameterTables ?? [];
      if (tableNames.length === 0) return { ...report, parameters: [] };

      const origin = resolveOriginKey(externalDb.typeOfOrigin);
      const reportWithAliases = applyReportColumnAliases(report, origin);
      const persistedByTableAndName = new Map(
        virtualParameters.map(param => [`${param.tableName}:${param.name}`, param])
      );
      const parameters: ServerReportParameterDefinition[] = tableNames.flatMap(tableName => {
        const table = defaultTablesByExternalDb[origin ?? 0]?.find(
          item => item.table === tableName
        );
        const aliases = getTableAliasEntry(origin, tableName, 'es')?.paramAliases ?? {};
        const reportableNames = getReportableParamNames(origin, tableName);
        const geoPartNames = (getGeneralInfoSchema(origin, tableName) ?? [])
          .filter(item => item.kind === 'geoPart')
          .map(item => `${item.paramName}.${item.part}`);
        const candidateNames = [
          ...(table?.defaultParams ?? [])
            .map(param => param.name)
            .filter((name): name is string => Boolean(name)),
          ...geoPartNames,
        ];

        return [...new Set(candidateNames)]
          .filter(name => reportableNames.has(name))
          .filter(name => name !== 'location' || geoPartNames.length === 0)
          .map(name => {
            const persisted = persistedByTableAndName.get(`${tableName}:${name}`);
            const type =
              persisted?.parameterType ??
              table?.defaultParams?.find(param => param.name === name)?.parameterType ??
              'text';
            return {
              key: name,
              name:
                aliases[name] ??
                (name.startsWith('location.')
                  ? name.replace('location.', '').replace(/^./, value => value.toUpperCase())
                  : name),
              type,
              tableName,
              pivotable: isPivotableParameterType(type),
            };
          });
      });

      return {
        ...reportWithAliases,
        parameters,
      };
    })
  );

  return enriched;
}

async function resolveAuthorizedExternalDb(externalDbId: string, userId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(Types.ObjectId.isValid(externalDbId), 400, t.ERR_EXTERNAL_DB_ID_INVALID);

  const externalDb = (await ExternalDb.findById(externalDbId).lean().exec()) as IExternalDb | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  assertOrThrow(externalDb.companyId, 500, t.ERR_EXTERNAL_DB_COMPANY_MISMATCH);

  const companyId = String(externalDb.companyId);
  const user = await User.findById(userId).select('companyIds').lean().exec();
  assertOrThrow(user, 401, t.AUTH_INVALID_TOKEN);
  assertOrThrow(
    user.companyIds?.some(ownedCompanyId => String(ownedCompanyId) === companyId),
    403,
    t.ERR_COMPANY_ACCESS_DENIED
  );

  return externalDb;
}

/** Autoriza la fuente y enriquece el catalogo con parametros cargados en lote para la empresa. */
export async function getAvailableReports(
  externalDbId?: string,
  userId?: string,
  lang?: string
): Promise<ClientReportsResponse> {
  if (!externalDbId) return { reports: getReportCatalog() };

  assertOrThrow(userId, 401, getServerTexts(lang).AUTH_INVALID_TOKEN);
  const externalDb = await resolveAuthorizedExternalDb(externalDbId, userId, lang);
  const companyExternalDbs = (await ExternalDb.find({ companyId: externalDb.companyId })
    .select('tables')
    .lean()
    .exec()) as unknown as Array<{ tables?: IExternalDb['tables'] }>;
  const tableNames = new Set(
    companyExternalDbs.flatMap(source => (source.tables ?? []).map(table => table.name))
  );
  return {
    reports: await enrichReportCatalog(getReportCatalogForTables(tableNames), externalDb),
  };
}

async function resolveReportContext(externalDbId: string, userId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(Types.ObjectId.isValid(externalDbId), 400, t.ERR_EXTERNAL_DB_ID_INVALID);

  const externalDb = await resolveAuthorizedExternalDb(externalDbId, userId, lang);

  const companyId = String(externalDb.companyId);
  const company = await Company.findById(companyId).select('dataDbName').lean().exec();
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  assertOrThrow(company.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  return {
    companyId,
    externalDb,
    externalDbs: (await ExternalDb.find({ companyId }).lean().exec()) as IExternalDb[],
    tenantConnection: getTenantConnection(company.dataDbName),
    lang,
  };
}

/** Autoriza la fuente antes de consultar solo la disponibilidad historica del reporte. */
export async function getReportComparisonOptions(
  reportKey: string,
  externalDbId: string,
  userId: string,
  filters: Record<string, unknown>,
  lang?: string
): Promise<NonNullable<ReportExecutionResult['comparisonOptions']>> {
  const strategy = getReportStrategy(reportKey, lang);
  const context = await resolveReportContext(externalDbId, userId, lang);
  strategy.validateFilters(filters, lang);
  return {
    currentYear: new Date().getUTCFullYear(),
    availableYears: await getAvailableReportComparisonYears(strategy, filters, context),
  };
}

/** Ejecuta una Strategy autorizada; solo descubre y calcula historicos si se pidieron explicitamente. */
export async function executeReport(
  reportKey: string,
  externalDbId: string,
  userId: string,
  filters: Record<string, unknown>,
  lang?: string,
  options: { paginate?: boolean } = {}
): Promise<ReportExecutionResult> {
  const strategy = getReportStrategy(reportKey, lang);
  const context = await resolveReportContext(externalDbId, userId, lang);
  const validatedFilters = strategy.validateFilters(filters, lang);

  const result = await strategy.execute(validatedFilters, context);
  const queriedResult = applyReportQuery(
    result,
    filters,
    strategy.definition,
    getServerTexts(lang).REPORT_TOTAL_GENERAL,
    options
  );
  if (!isReportComparisonRequested(filters, strategy.definition)) return queriedResult;

  const currentComparisonResult =
    options.paginate === false
      ? queriedResult
      : applyReportQuery(
          result,
          filters,
          strategy.definition,
          getServerTexts(lang).REPORT_TOTAL_GENERAL,
          { paginate: false }
        );
  const comparisonRequest = filters.comparison;
  const comparisonEligible =
    hasDateRange(filters) &&
    isCurrentYearDateRange(filters, lang) &&
    (strategy.definition.columns ?? []).some(column =>
      ['number', 'numeric', 'decimal', 'integer'].includes(column.type?.toLowerCase() ?? '')
    );

  if (comparisonEligible) {
    const currentPeriod = getCurrentPeriod(filters, lang);
    const availablePeriods = new Map<
      number,
      { period: ReturnType<typeof getComparisonPeriod>; result: typeof queriedResult }
    >();
    const candidateYears =
      strategy.getAvailableComparisonYears && !filters.search
        ? await strategy.getAvailableComparisonYears(filters, context)
        : null;
    for (let offset = -1; offset >= -10; offset -= 1) {
      const period = getComparisonPeriod(filters, offset, lang);
      const year = Number(period.key);
      if (candidateYears) {
        if (candidateYears.includes(year))
          availablePeriods.set(year, { period, result: { ...queriedResult, data: [] } });
        continue;
      }
      const yearFilters = withComparisonPeriod(filters, period);
      delete yearFilters.comparison;
      const yearResult = await strategy.execute(
        strategy.validateFilters(yearFilters, lang),
        context
      );
      const queriedYear = applyReportQuery(
        yearResult,
        yearFilters,
        strategy.definition,
        getServerTexts(lang).REPORT_TOTAL_GENERAL,
        { paginate: false }
      );
      if (queriedYear.data.length > 0)
        availablePeriods.set(Number(period.key), { period, result: queriedYear });
    }

    const comparisonOptions = {
      currentYear: Number(currentPeriod.key),
      availableYears: [...availablePeriods.keys()].sort((a, b) => b - a),
    };
    const requestedYears =
      comparisonRequest &&
      typeof comparisonRequest === 'object' &&
      Array.isArray((comparisonRequest as { years?: unknown }).years)
        ? (comparisonRequest as { years: unknown[] }).years
            .map(year => Number(year))
            .filter(year => Number.isInteger(year))
            .filter(year => comparisonOptions.availableYears.includes(year))
        : [];

    const selectedYears = requestedYears.length > 0 ? [...new Set(requestedYears.map(Number))] : [];
    if (selectedYears.length > 0) {
      const comparisons = (
        await Promise.all(
          selectedYears.map(async year => {
            const selected = availablePeriods.get(year);
            if (!selected) return [];
            let previousResult = selected.result;
            if (candidateYears) {
              const previousFilters = withComparisonPeriod(filters, selected.period);
              delete previousFilters.comparison;
              previousResult = applyReportQuery(
                await strategy.execute(strategy.validateFilters(previousFilters, lang), context),
                previousFilters,
                strategy.definition,
                getServerTexts(lang).REPORT_TOTAL_GENERAL,
                { paginate: false }
              );
            }
            const result = buildComparisonResult(
              currentComparisonResult.data as Record<string, unknown>[],
              previousResult.data as Record<string, unknown>[],
              strategy.definition,
              getServerTexts(lang).REPORT_TOTAL_GENERAL,
              { current: currentPeriod, previous: selected.period }
            );
            return result ? [{ year, result }] : [];
          })
        )
      ).flat();
      return {
        ...queriedResult,
        comparison: comparisons[0]?.result,
        comparisons,
        comparisonOptions,
      };
    }

    return { ...queriedResult, comparisonOptions };
  }

  if (
    comparisonRequest &&
    typeof comparisonRequest === 'object' &&
    (comparisonRequest as { enabled?: unknown }).enabled === true &&
    hasDateRange(filters) &&
    isCurrentYearDateRange(filters, lang)
  ) {
    const offsetYears = Number((comparisonRequest as { offsetYears?: unknown }).offsetYears ?? -1);
    const previousPeriod = getComparisonPeriod(
      filters,
      Number.isInteger(offsetYears) ? offsetYears : -1,
      lang
    );
    const previousFilters = withComparisonPeriod(filters, previousPeriod);
    delete previousFilters.comparison;
    const previousValidatedFilters = strategy.validateFilters(previousFilters, lang);
    const previousResult = await strategy.execute(previousValidatedFilters, context);
    const previousComparisonResult = applyReportQuery(
      previousResult,
      previousFilters,
      strategy.definition,
      getServerTexts(lang).REPORT_TOTAL_GENERAL,
      { paginate: false }
    );
    const comparison = buildComparisonResult(
      currentComparisonResult.data as Record<string, unknown>[],
      previousComparisonResult.data as Record<string, unknown>[],
      strategy.definition,
      getServerTexts(lang).REPORT_TOTAL_GENERAL,
      { current: getCurrentPeriod(filters, lang), previous: previousPeriod }
    );

    return { ...queriedResult, comparison: comparison ?? undefined };
  }

  return queriedResult;
}
