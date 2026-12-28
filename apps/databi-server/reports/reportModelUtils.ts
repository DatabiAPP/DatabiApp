import type { CompanyAdvancedSettings, IExternalDb } from '@ikxvxn/databi-sharedtypes';
import type mongoose from 'mongoose';
import DynamicModelRegistry from '../utils/dynamicModelRegistry.js';
import VirtualParamModel from '../models/virtualParamModel.js';
import { getCalculatedLogicalRules } from '../utils/logicalRuleMetadata.js';
import { getComparisonPeriod } from './reportComparison.js';
import { parseReportDate } from './dateUtils.js';
import {
  buildCompanyCurrencyExpressions,
  buildCurrencyNormalizationExpression,
  getCompanyCurrencyForSource,
} from './currency.js';
import type { BillingSourceFields } from './reportTypes.js';
import { buildCustomerHierarchy } from '../utils/customerHierarchy.js';
import { buildCustomerMetadataCacheKey, getReportExecutionCache } from './reportExecutionCache.js';

export const CONSOLIDATED_CUSTOMER_PARAM = 'consolidatedCustomer';

export interface CustomerConsolidationMap {
  byId: Map<string, string | null>;
  byName: Map<string, string>;
}

export interface CustomerMetadata {
  consolidation: CustomerConsolidationMap;
  hierarchy: ReturnType<typeof buildCustomerHierarchy>;
  __approxBytes?: number;
}

export interface CustomerMetadataCacheScope {
  companyId?: string;
  reportDataRevision?: number;
}

export function normalizeCustomerLookup(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const normalized = String(value).trim().toLocaleLowerCase();
  return normalized || undefined;
}

function buildConsolidationMap(rows: readonly Record<string, unknown>[]): CustomerConsolidationMap {
  const result: CustomerConsolidationMap = { byId: new Map(), byName: new Map() };
  const names = new Map<string, { identity: string; group: string | null } | null>();

  for (const row of rows) {
    const consolidatedCustomer =
      typeof row[CONSOLIDATED_CUSTOMER_PARAM] === 'string'
        ? row[CONSOLIDATED_CUSTOMER_PARAM].trim()
        : '';
    const customerId = normalizeCustomerLookup(row.Id);
    const customerName = normalizeCustomerLookup(row.FullName);
    if (customerId && !result.byId.has(customerId)) {
      result.byId.set(customerId, consolidatedCustomer || null);
    }
    if (customerName) {
      const identity = customerId ? `id:${customerId}` : `document:${String(row._id)}`;
      const group = consolidatedCustomer || null;
      if (!names.has(customerName)) {
        names.set(customerName, { identity, group });
      } else {
        const previous = names.get(customerName);
        if (previous && (previous.identity !== identity || previous.group !== group)) {
          names.set(customerName, null);
        }
      }
    }
  }

  for (const [name, candidate] of names) {
    if (candidate?.group) result.byName.set(name, candidate.group);
  }
  return result;
}

/**
 * Single projected read of `Customer` returning both consolidation aliases and
 * hierarchy lookup structures. Cached per `(companyId, reportDataRevision, externalDbId)`.
 */
export async function loadCustomerMetadata(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  cacheScope?: CustomerMetadataCacheScope
): Promise<CustomerMetadata> {
  const customerTable = externalDb.tables?.find(table => table.name === 'Customer');
  if (!customerTable) {
    return {
      consolidation: { byId: new Map(), byName: new Map() },
      hierarchy: buildCustomerHierarchy([]),
    };
  }

  const compute = async (): Promise<CustomerMetadata> => {
    const customerModel = getReportDynamicModel(externalDb, tenantConnection, customerTable);
    const rows = (await customerModel.collection
      .find(
        {},
        {
          projection: {
            Id: 1,
            ParentId: 1,
            Sublevel: 1,
            Name: 1,
            FullName: 1,
            [CONSOLIDATED_CUSTOMER_PARAM]: 1,
          },
        }
      )
      .toArray()) as Record<string, unknown>[];
    return {
      consolidation: buildConsolidationMap(rows),
      hierarchy: buildCustomerHierarchy(rows),
      // Account for closure-captured customer hierarchy Maps in reportExecutionCache sizing.
      __approxBytes: rows.length * 384,
    };
  };

  if (cacheScope?.companyId && cacheScope.reportDataRevision !== undefined) {
    const key = buildCustomerMetadataCacheKey({
      companyId: cacheScope.companyId,
      reportDataRevision: cacheScope.reportDataRevision,
      externalDbId: String(externalDb._id),
    });
    return getReportExecutionCache().getOrCompute(key, compute, {
      companyId: cacheScope.companyId,
    });
  }

  return compute();
}

export async function loadCustomerHierarchy(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  cacheScope?: CustomerMetadataCacheScope
) {
  return (await loadCustomerMetadata(externalDb, tenantConnection, cacheScope)).hierarchy;
}

/** Carga una vez los aliases consolidados para enriquecer reportes que parten de Invoice. */
export async function loadCustomerConsolidationMap(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  cacheScope?: CustomerMetadataCacheScope
): Promise<CustomerConsolidationMap> {
  return (await loadCustomerMetadata(externalDb, tenantConnection, cacheScope)).consolidation;
}

export function resolveCustomerConsolidation(
  customerMap: CustomerConsolidationMap,
  customerId?: unknown,
  customerName?: unknown
): string | null {
  const byId = normalizeCustomerLookup(customerId);
  if (byId) {
    return customerMap.byId.get(byId) ?? null;
  }

  const byName = normalizeCustomerLookup(customerName);
  return (byName ? customerMap.byName.get(byName) : undefined) ?? null;
}

/** Consulta fechas y moneda para devolver anos con datos, sin ejecutar reportes completos.
 * Omite tablas no configuradas y propaga errores de fecha o de acceso a MongoDB. */
export async function queryReportAvailableYears(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  tableNames: readonly string[],
  filters: Record<string, unknown>,
  sourceFields: BillingSourceFields,
  lang?: string,
  companySettings?: CompanyAdvancedSettings
): Promise<number[]> {
  const ranges = Array.from({ length: 10 }, (_unused, index) => {
    const period = getComparisonPeriod(filters, -index - 1, lang);
    const endExclusive = parseReportDate(period.endDate, 'endDate', lang);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    return {
      [sourceFields.date]: {
        $gte: parseReportDate(period.startDate, 'startDate', lang),
        $lt: endExclusive,
      },
    };
  });
  const currency = String(filters.currency ?? '')
    .trim()
    .toLowerCase();
  const rows = await Promise.all(
    externalDbs.flatMap(source =>
      tableNames.flatMap(tableName => {
        const table = source.tables?.find(candidate => candidate.name === tableName);
        if (!table) return [];
        const pipeline: mongoose.PipelineStage[] = [{ $match: { $or: ranges } }];
        const currencyInput = {
          $ifNull: [`$${sourceFields.currencyName}`, `$${sourceFields.currencyId}`],
        };
        const companyCurrency = getCompanyCurrencyForSource(companySettings, String(source._id));
        const expressions = companyCurrency
          ? buildCompanyCurrencyExpressions(currencyInput, companyCurrency.settings, lang)
          : undefined;
        if (expressions) pipeline.push({ $match: { $expr: expressions.allowed } });
        if (currency && currency !== 'all' && currency !== 'todos') {
          pipeline.push({
            $match: {
              $expr: {
                $eq: [
                  {
                    $toLower: expressions?.currency ?? buildCurrencyNormalizationExpression(currencyInput, lang),
                  },
                  currency,
                ],
              },
            },
          });
        }
        pipeline.push({ $group: { _id: { $year: `$${sourceFields.date}` } } });
        return [
          getReportDynamicModel(source, tenantConnection, table)
            .aggregate<{ _id: number }>(pipeline)
            .exec(),
        ];
      })
    )
  );
  return [...new Set(rows.flat().map(row => row._id))].sort((left, right) => right - left);
}

/** Carga reglas de todas las fuentes en una consulta y mezcla defaults con sus overrides.
 * Devuelve mapas por fuente y tabla; no cachea datos ni oculta errores de lectura. */
export async function loadReportLogicalRules(
  externalDbs: readonly IExternalDb[],
  tableNames: readonly string[]
) {
  const virtualParams =
    externalDbs.length && tableNames.length
      ? await VirtualParamModel.find({
          externalDbId: { $in: externalDbs.map(source => String(source._id)) },
          tableName: { $in: tableNames },
          populationMethod: 'logical_rule',
        }).lean()
      : [];
  return new Map(
    externalDbs.map(source => [
      String(source._id),
      new Map(
        tableNames.map(tableName => [
          tableName,
          getCalculatedLogicalRules(
            source.typeOfOrigin,
            tableName,
            virtualParams.filter(
              param => param.externalDbId === String(source._id) && param.tableName === tableName
            )
          ),
        ])
      ),
    ])
  );
}

/**
 * Resuelve el modelo dinámico (colección `{tabla}_{externalDbId}`) de una tabla
 * de reporte sobre la conexión del tenant. Compartido por todas las estrategias
 * de `reports/strategies/*` para evitar reimplementar el mismo lookup.
 */
export function getReportDynamicModel(
  externalDb: IExternalDb,
  tenantConnection: mongoose.Connection,
  table: NonNullable<IExternalDb['tables']>[number]
) {
  const collectionName = DynamicModelRegistry.getInstance().getCollectionName(
    table.name,
    String(externalDb._id)
  );
  return DynamicModelRegistry.getInstance().getDynamicModel(
    tenantConnection,
    collectionName,
    table.params,
    table.name
  );
}
