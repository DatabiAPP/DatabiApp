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
import { applyReportQuery, validateReportOptionFilters } from '../reports/reportQuery.js';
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
  ReportContext,
  ReportExecutionResult,
  ServerReportDefinition,
  ServerReportParameterDefinition,
} from '../reports/reportTypes.js';
import {
  buildReportCacheKey,
  getReportExecutionCache,
  resolveCompanyReportDataRevision,
} from '../reports/reportExecutionCache.js';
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

export interface ReportContextMeta {
  companyId: string;
  reportDataRevision: number;
}

export interface ReportServiceOptions {
  authorizedCompanyId?: string;
  onContextResolved?: (meta: ReportContextMeta) => void;
}

export interface ExecuteReportOptions extends ReportServiceOptions {
  paginate?: boolean;
}

async function resolveAuthorizedExternalDb(
  externalDbId: string,
  userId: string,
  lang?: string,
  authorizedCompanyId?: string
) {
  const t = getServerTexts(lang);
  assertOrThrow(Types.ObjectId.isValid(externalDbId), 400, t.ERR_EXTERNAL_DB_ID_INVALID);

  const externalDb = (await ExternalDb.findById(externalDbId).lean().exec()) as IExternalDb | null;
  assertOrThrow(externalDb, 404, t.REPORT_EXTERNAL_DB_NOT_FOUND);
  assertOrThrow(externalDb.companyId, 500, t.ERR_EXTERNAL_DB_COMPANY_MISMATCH);

  const companyId = String(externalDb.companyId);
  if (authorizedCompanyId !== undefined) {
    assertOrThrow(companyId === authorizedCompanyId, 403, t.ERR_COMPANY_ACCESS_DENIED);
  } else {
    const assignment = await AuthorizationAssignment.exists({ userId, companyId });
    assertOrThrow(
      assignment,
      403,
      t.ERR_COMPANY_ACCESS_DENIED
    );
  }

  return externalDb;
}

/** Autoriza la fuente y enriquece el catalogo con parametros cargados en lote para la empresa. */
export async function getAvailableReports(
  externalDbId?: string,
  userId?: string,
  lang?: string,
  options?: ReportServiceOptions
): Promise<ClientReportsResponse> {
  if (!externalDbId) return { reports: getReportCatalog() };

  assertOrThrow(userId, 401, getServerTexts(lang).AUTH_INVALID_TOKEN);
  const externalDb = await resolveAuthorizedExternalDb(
    externalDbId,
    userId,
    lang,
    options?.authorizedCompanyId
  );
  const companyId = String(externalDb.companyId);
  const [companyExternalDbs, reportDataRevision] = await Promise.all([
    ExternalDb.find({
      companyId: externalDb.companyId,
    })
      .select('typeOfOrigin tables')
      .lean()
      .exec() as unknown as Promise<Array<Pick<IExternalDb, 'typeOfOrigin' | 'tables'>>>,
    options?.onContextResolved
      ? resolveCompanyReportDataRevision(companyId)
      : Promise.resolve(null),
  ]);
  if (options?.onContextResolved && reportDataRevision !== null) {
    options.onContextResolved({ companyId, reportDataRevision });
  }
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

export type ResolvedReportStrategy = ReturnType<typeof getReportStrategy>;

async function resolveReportContext(
  externalDbId: string,
  userId: string,
  lang?: string,
  options?: ReportServiceOptions & { reportKey?: string }
): Promise<{ context: ReportContext; strategy?: ResolvedReportStrategy }> {
  const t = getServerTexts(lang);
  const externalDb = await resolveAuthorizedExternalDb(
    externalDbId,
    userId,
    lang,
    options?.authorizedCompanyId
  );
  const strategy = options?.reportKey
    ? getReportStrategy(options.reportKey, externalDb.typeOfOrigin, lang)
    : undefined;
  const sourceScope = strategy?.sourceScope ?? 'singleSource';

  const companyId = String(externalDb.companyId);
  const [company, externalDbs, effectiveSettings] = await Promise.all([
    Company.findById(companyId)
      .select('dataDbName reportDataRevision')
      .lean<{ dataDbName?: string; reportDataRevision?: number } | null>()
      .exec(),
    sourceScope === 'companyOriginSources'
      ? (ExternalDb.find({ companyId }).lean().exec() as Promise<IExternalDb[]>)
      : Promise.resolve([externalDb]),
    getEffectiveCompanyAdvancedSettings(companyId),
  ]);
  assertOrThrow(company, 404, t.ERR_COMPANY_NOT_FOUND);
  assertOrThrow(company.dataDbName, 500, t.ERR_COMPANY_NO_TENANT_DB);

  const reportDataRevision = company.reportDataRevision ?? 0;
  options?.onContextResolved?.({ companyId, reportDataRevision });

  return {
    strategy,
    context: {
      companyId,
      reportDataRevision,
      externalDb,
      externalDbs: externalDbs.filter(
        source => source.typeOfOrigin === externalDb.typeOfOrigin
      ),
      tenantConnection: getTenantConnection(company.dataDbName),
      ...(effectiveSettings.configured ? { companySettings: effectiveSettings.settings } : {}),
      lang,
    },
  };
}

async function executeStrategyCached(
  strategy: ResolvedReportStrategy,
  reportKey: string,
  validatedFilters: Record<string, unknown>,
  context: ReportContext
): Promise<ReportExecutionResult> {
  const cacheKey = buildReportCacheKey({
    companyId: context.companyId,
    reportDataRevision: context.reportDataRevision ?? 0,
    reportKey,
    externalDbId: String(context.externalDb._id),
    filters: validatedFilters,
    companySettings: context.companySettings,
    lang: context.lang,
  });
  return getReportExecutionCache().getOrCompute(
    cacheKey,
    () => strategy.execute(validatedFilters, context),
    { companyId: context.companyId }
  );
}

export async function getAuthorizedReportDefinition(
  reportKey: string,
  externalDbId: string,
  userId: string,
  lang?: string,
  options?: ReportServiceOptions
) {
  const externalDb = await resolveAuthorizedExternalDb(
    externalDbId,
    userId,
    lang,
    options?.authorizedCompanyId
  );
  const definition = getReportStrategy(reportKey, externalDb.typeOfOrigin, lang).definition;
  return (await enrichReportCatalog([definition], externalDb, lang))[0] ?? definition;
}

async function resolveOptionFilters(
  input: unknown,
  definition: ServerReportDefinition,
  externalDb: IExternalDb,
  lang?: string
) {
  if (input === undefined) return [];
  const [enriched] = await enrichReportCatalog([definition], externalDb, lang);
  return validateReportOptionFilters(input, enriched ?? definition, lang);
}

/** Autoriza la fuente antes de consultar solo la disponibilidad historica del reporte. */
export async function getReportComparisonOptions(
  reportKey: string,
  externalDbId: string,
  userId: string,
  filters: Record<string, unknown>,
  lang?: string,
  options?: ReportServiceOptions
): Promise<NonNullable<ReportExecutionResult['comparisonOptions']>> {
  const { context, strategy } = await resolveReportContext(externalDbId, userId, lang, {
    ...options,
    reportKey,
  });
  const resolvedStrategy = strategy ?? getReportStrategy(reportKey, context.externalDb.typeOfOrigin, lang);
  const { optionFilters: requestedOptionFilters, ...strategyFilters } = filters;
  const optionFilters = await resolveOptionFilters(requestedOptionFilters, resolvedStrategy.definition, context.externalDb, lang);
  resolvedStrategy.validateFilters(strategyFilters, lang);
  return {
    currentYear: new Date().getUTCFullYear(),
    availableYears: await getAvailableReportComparisonYears(resolvedStrategy, strategyFilters, context, optionFilters),
  };
}

/** Ejecuta una Strategy autorizada; solo descubre y calcula historicos si se pidieron explicitamente. */
export async function executeReport(
  reportKey: string,
  externalDbId: string,
  userId: string,
  filters: Record<string, unknown>,
  lang?: string,
  options: ExecuteReportOptions = {}
): Promise<ReportExecutionResult> {
  const { context, strategy } = await resolveReportContext(externalDbId, userId, lang, {
    ...options,
    reportKey,
  });
  const resolvedStrategy = strategy ?? getReportStrategy(reportKey, context.externalDb.typeOfOrigin, lang);
  const { optionFilters: requestedOptionFilters, ...strategyFilters } = filters;
  const optionFilters = await resolveOptionFilters(requestedOptionFilters, resolvedStrategy.definition, context.externalDb, lang);
  filters = strategyFilters;
  const validatedFilters = resolvedStrategy.validateFilters(filters, lang);

  const result = await executeStrategyCached(resolvedStrategy, reportKey, validatedFilters, context);
  const queriedResult = applyReportQuery(
    result,
    filters,
    resolvedStrategy.definition,
    getServerTexts(lang).REPORT_TOTAL_GENERAL,
    { paginate: options.paginate, optionFilters }
  );
  if (!isReportComparisonRequested(filters, resolvedStrategy.definition)) return queriedResult;

  const currentComparisonResult =
    options.paginate === false
      ? queriedResult
      : applyReportQuery(
          result,
          filters,
          resolvedStrategy.definition,
          getServerTexts(lang).REPORT_TOTAL_GENERAL,
          { paginate: false, optionFilters }
        );
  const comparisonRequest = filters.comparison;
  const comparisonEligible =
    hasDateRange(filters) &&
    isCurrentYearDateRange(filters, lang) &&
    (resolvedStrategy.definition.columns ?? []).some(column =>
      ['number', 'numeric', 'decimal', 'integer'].includes(column.type?.toLowerCase() ?? '')
    );

  if (comparisonEligible) {
    const currentPeriod = getCurrentPeriod(filters, lang);
    const availablePeriods = new Map<
      number,
      { period: ReturnType<typeof getComparisonPeriod>; result: typeof queriedResult }
    >();
    const candidateYears =
      resolvedStrategy.getAvailableComparisonYears && !filters.search &&
      !optionFilters.some(({ values }) => values.length)
        ? await resolvedStrategy.getAvailableComparisonYears(filters, context)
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
      const yearResult = await executeStrategyCached(
        resolvedStrategy,
        reportKey,
        resolvedStrategy.validateFilters(yearFilters, lang),
        context
      );
      const queriedYear = applyReportQuery(
        yearResult,
        yearFilters,
        resolvedStrategy.definition,
        getServerTexts(lang).REPORT_TOTAL_GENERAL,
        { paginate: false, optionFilters }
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
                await executeStrategyCached(
                  resolvedStrategy,
                  reportKey,
                  resolvedStrategy.validateFilters(previousFilters, lang),
                  context
                ),
                previousFilters,
                resolvedStrategy.definition,
                getServerTexts(lang).REPORT_TOTAL_GENERAL,
                { paginate: false, optionFilters }
              );
            }
            const comparison = buildComparisonResult(
              currentComparisonResult.data as Record<string, unknown>[],
              previousResult.data as Record<string, unknown>[],
              resolvedStrategy.definition,
              getServerTexts(lang).REPORT_TOTAL_GENERAL,
              { current: currentPeriod, previous: selected.period }
            );
            return comparison ? [{ year, result: comparison }] : [];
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
    const previousValidatedFilters = resolvedStrategy.validateFilters(previousFilters, lang);
    const previousResult = await executeStrategyCached(
      resolvedStrategy,
      reportKey,
      previousValidatedFilters,
      context
    );
    const previousComparisonResult = applyReportQuery(
      previousResult,
      previousFilters,
      resolvedStrategy.definition,
      getServerTexts(lang).REPORT_TOTAL_GENERAL,
      { paginate: false, optionFilters }
    );
    const comparison = buildComparisonResult(
      currentComparisonResult.data as Record<string, unknown>[],
      previousComparisonResult.data as Record<string, unknown>[],
      resolvedStrategy.definition,
      getServerTexts(lang).REPORT_TOTAL_GENERAL,
      { current: getCurrentPeriod(filters, lang), previous: previousPeriod }
    );

    return { ...queriedResult, comparison: comparison ?? undefined };
  }

  return queriedResult;
}
