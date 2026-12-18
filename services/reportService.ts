import { Types } from 'mongoose';
import { Company } from '../models/companyModel.js';
import ExternalDb from '../models/externalDbModel.js';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getTenantConnection } from '../utils/tenantConnection.js';
import {
  getReportCatalog,
  getReportCatalogForTables,
  getReportProvider,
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
import type { ClientReportsResponse, IExternalDb } from '@ikxvxn/databi-sharedtypes';
import { AuthorizationAssignment } from '../models/authorizationModels.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { getEffectiveCompanyAdvancedSettings } from './companyAdvancedSettingsService.js';

async function enrichReportCatalog(
  reports: ServerReportDefinition[],
  externalDb: IExternalDb,
  lang?: string
) {
  const provider = getReportProvider(externalDb.typeOfOrigin, lang);
  const allTableNames = [...new Set([
    ...reports.flatMap(report => report.parameterTables ?? []),
    ...(provider.getCatalogEnrichmentTables?.(reports) ?? []),
  ])];
  if (!allTableNames.length) return reports;
  const virtualParameters = (await VirtualParamModel.find({
        externalDbId: String(externalDb._id),
        tableName: { $in: allTableNames },
        status: { $ne: 'deleting' },
      })
        .select('name parameterType tableName populationMethod expression')
        .lean()
        .exec()
      ) as Array<{ name: string; tableName: string; parameterType?: string;
        populationMethod?: string; expression?: string }>;
  return provider.enrichReportCatalog
    ? provider.enrichReportCatalog(reports, externalDb, virtualParameters, lang)
    : reports;
}

async function resolveAuthorizedExternalDb(externalDbId: string, userId: string, lang?: string) {
  const t = getServerTexts(lang);
  assertOrThrow(Types.ObjectId.isValid(externalDbId), 400, t.ERR_EXTERNAL_DB_ID_INVALID);

  const externalDb = (await ExternalDb.findById(externalDbId).lean().exec()) as IExternalDb | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  assertOrThrow(externalDb.companyId, 500, t.ERR_EXTERNAL_DB_COMPANY_MISMATCH);

  const companyId = String(externalDb.companyId);
  const assignment = await AuthorizationAssignment.exists({ userId, companyId });
  assertOrThrow(
    assignment,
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
  const companyExternalDbs = (await ExternalDb.find({
    companyId: externalDb.companyId,
  })
    .select('typeOfOrigin tables')
    .lean()
    .exec()) as unknown as Array<Pick<IExternalDb, 'typeOfOrigin' | 'tables'>>;
  const tableNames = new Set(
    companyExternalDbs
      .filter(source => source.typeOfOrigin === externalDb.typeOfOrigin)
      .flatMap(source => (source.tables ?? []).map(table => table.name))
  );
  const reports = getReportCatalogForTables(
    externalDb.typeOfOrigin,
    tableNames,
    lang,
    (externalDb.tables ?? []).map(table => table.name)
  );
  return {
    reports: await enrichReportCatalog(reports, externalDb, lang),
  };
}

async function resolveReportContext(externalDbId: string, userId: string, lang?: string) {
  const t = getServerTexts(lang);
  const externalDb = await resolveAuthorizedExternalDb(externalDbId, userId, lang);

  const companyId = String(externalDb.companyId);
  const [company, externalDbs, effectiveSettings] = await Promise.all([
    Company.findById(companyId).select('dataDbName').lean().exec(),
    ExternalDb.find({ companyId }).lean().exec(),
    getEffectiveCompanyAdvancedSettings(companyId),
  ]);
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  assertOrThrow(company.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  return {
    companyId,
    externalDb,
    externalDbs: (externalDbs as IExternalDb[]).filter(
      source => source.typeOfOrigin === externalDb.typeOfOrigin
    ),
    tenantConnection: getTenantConnection(company.dataDbName),
    ...(effectiveSettings.configured ? { companySettings: effectiveSettings.settings } : {}),
    lang,
  };
}

export async function getAuthorizedReportDefinition(
  reportKey: string,
  externalDbId: string,
  userId: string,
  lang?: string
) {
  const externalDb = await resolveAuthorizedExternalDb(externalDbId, userId, lang);
  const definition = getReportStrategy(reportKey, externalDb.typeOfOrigin, lang).definition;
  return (await enrichReportCatalog([definition], externalDb, lang))[0] ?? definition;
}

/** Autoriza la fuente antes de consultar solo la disponibilidad historica del reporte. */
export async function getReportComparisonOptions(
  reportKey: string,
  externalDbId: string,
  userId: string,
  filters: Record<string, unknown>,
  lang?: string
): Promise<NonNullable<ReportExecutionResult['comparisonOptions']>> {
  const context = await resolveReportContext(externalDbId, userId, lang);
  const strategy = getReportStrategy(reportKey, context.externalDb.typeOfOrigin, lang);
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
  const context = await resolveReportContext(externalDbId, userId, lang);
  const strategy = getReportStrategy(reportKey, context.externalDb.typeOfOrigin, lang);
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
