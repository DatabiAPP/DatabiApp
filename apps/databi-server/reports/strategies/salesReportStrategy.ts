import {
  billingDocuments,
  billingSourceFields,
  billingReportKeys,
  reportColumnKeys,
  sumReportField,
  sumReportHomeCurrencyRows,
  type ReportHomeCurrencyValues,
  type DatedReportFilters,
} from '@ikxvxn/databi-sharedtypes';
import type mongoose from 'mongoose';
import { getServerTexts } from '../../i18n/index.js';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import {
  compileAggregateLogicalRule,
  compileCalculatedField,
  getAggregateSignedOperands,
} from '../../utils/logicalRuleCompiler.js';
import { getCompanyCurrencyForSource, normalizeCurrency } from '../currency.js';
import {
  buildHomeCurrencyGroupFields,
  buildHomeCurrencyProjection,
  getCompleteHomeCurrencyAmount,
  normalizeReportHomeCurrencyValues,
} from '../homeCurrency.js';
import { parseReportDate, validateDateRangeFilters } from '../dateUtils.js';
import {
  getReportDynamicModel,
  loadCustomerConsolidationMap,
  loadCustomerHierarchy,
  loadReportLogicalRules,
  normalizeCustomerLookup,
  queryReportAvailableYears,
  resolveCustomerConsolidation,
} from '../reportModelUtils.js';
import { quickBooksDesktopBillingSourceFields } from '../origins/quickbooksDesktop/sourceFields.js';
import {
  buildQuickBooksHomeCurrencyFields,
  quickBooksAmountCompilation,
} from '../origins/quickbooksDesktop/homeCurrency.js';
import type { ReportContext, ReportStrategy } from '../reportTypes.js';

const CUSTOMER_CURRENCY_MODE = 'customerCurrency';
const CONSOLIDATED_CUSTOMER_MODE = 'consolidated';
const SALES_CUSTOMER_MODES = [CUSTOMER_CURRENCY_MODE, CONSOLIDATED_CUSTOMER_MODE] as const;
const salesCompositeExpression = [
  sumReportField(billingDocuments.invoice.tableName, billingSourceFields.totalAmount),
  '-',
  sumReportField(billingDocuments.invoice.tableName, billingSourceFields.tax),
  '+',
  sumReportField(billingDocuments.salesReceipt.tableName, billingSourceFields.totalAmount),
  '-',
  sumReportField(billingDocuments.salesReceipt.tableName, billingSourceFields.tax),
  '-',
  sumReportField(billingDocuments.creditMemo.tableName, billingSourceFields.totalAmount),
  '+',
  sumReportField(billingDocuments.creditMemo.tableName, billingSourceFields.tax),
].join(' ');
export const salesCompositeTerms = getAggregateSignedOperands(
  compileAggregateLogicalRule(salesCompositeExpression)
);
const salesAliases = getServerTexts().REPORT_ALIASES[billingReportKeys.sales];

export interface SalesReportFilters extends DatedReportFilters {
  salesCustomerMode: (typeof SALES_CUSTOMER_MODES)[number];
}

export interface SalesReportRow {
  currency: string;
  customerName: string;
  netSales: number | null;
  customerHierarchy?: string;
  _homeCurrency?: ReportHomeCurrencyValues;
}

interface AggregatedSalesRow {
  customerId: string | null;
  unidentifiedDocumentId?: unknown;
  customerName: string;
  currency: string;
  netSales: number | null;
  missingAmounts: number;
  _homeCurrency: ReportHomeCurrencyValues;
}

interface SourceSalesRow extends AggregatedSalesRow {
  sourceId: string;
  tableName: string;
}

interface NativeSalesBucket {
  sourceId: string;
  customerId: string | null;
  customerName: string;
  currency: string;
  netSales: number;
  hasMissingAmount: boolean;
  homeCurrencyRows: Array<{ _homeCurrency: ReportHomeCurrencyValues }>;
}

interface ConsolidatedSalesBucket {
  sourceId: string;
  customerId: string | null;
  customerName: string;
  homeCurrencyRows: Array<{ _homeCurrency: ReportHomeCurrencyValues }>;
}

type SalesHierarchies = Map<string, Awaited<ReturnType<typeof loadCustomerHierarchy>>>;

function compareSalesCustomers(
  a: NativeSalesBucket | ConsolidatedSalesBucket,
  b: NativeSalesBucket | ConsolidatedSalesBucket,
  hierarchies: SalesHierarchies
) {
  return a.sourceId.localeCompare(b.sourceId) ||
    (hierarchies.get(a.sourceId)?.compare(a.customerId, b.customerId) ?? 0) ||
    a.customerName.localeCompare(b.customerName);
}

function salesCustomerHierarchy(row: NativeSalesBucket | ConsolidatedSalesBucket, hierarchies: SalesHierarchies, lang?: string) {
  const hierarchy = hierarchies.get(row.sourceId);
  return row.customerId && hierarchy ? {
    customerHierarchy: hierarchy.label(row.customerId, lang),
    ...hierarchy.fields(row.customerId, row.sourceId),
  } : {};
}

function isSalesCustomerMode(value: unknown): value is SalesReportFilters['salesCustomerMode'] {
  return SALES_CUSTOMER_MODES.some(mode => mode === value);
}

function buildSalesPipeline(
  externalDb: ReportContext['externalDb'],
  tableName: string,
  terms: Array<(typeof salesCompositeTerms)[number]>,
  rules: Map<string, string>,
  startDate: Date,
  endExclusive: Date,
  companyCurrency: ReturnType<typeof getCompanyCurrencyForSource>,
  separateUnidentified: boolean,
  lang?: string
): mongoose.PipelineStage[] {
  const amount = terms.reduce<unknown>((current, term, index) => {
    const operand = compileCalculatedField(term.fieldName, rules, {
      databaseId: String(externalDb._id),
      tableName,
      ...quickBooksAmountCompilation,
    });
    if (index === 0) return term.sign === -1 ? { $multiply: [-1, operand] } : operand;
    return term.sign === -1 ? { $subtract: [current, operand] } : { $add: [current, operand] };
  }, 0);
  const homeCurrencyFields = buildQuickBooksHomeCurrencyFields(
    tableName,
    { netSales: amount },
    lang,
    undefined,
    {},
    companyCurrency
  );

  return [
    {
      $match: {
        [quickBooksDesktopBillingSourceFields.date]: { $gte: startDate, $lt: endExclusive },
      },
    },
    { $addFields: { _netSalesAmount: amount } },
    ...homeCurrencyFields.map(fields => ({ $addFields: fields })),
    ...(companyCurrency ? [{ $match: { _reportCurrencyAllowed: true } }] : []),
    {
      // These collections contain individual documents, not customer rollups.
      $group: {
        _id: {
          customerId: { $ifNull: ['$CustomerId', null] },
          customerName: { $ifNull: ['$CustomerName', getServerTexts(lang).REPORT_NO_CUSTOMER] },
          currency: '$_reportCurrency',
          ...(separateUnidentified
            ? { unidentifiedDocumentId: {
              $cond: [
                { $eq: [{ $trim: { input: { $convert: { input: '$CustomerId', to: 'string', onError: '', onNull: '' } } } }, ''] },
                '$_id',
                null,
              ],
              } }
            : {}),
        },
        netSales: { $sum: '$_netSalesAmount' },
        missingAmounts: {
          $sum: { $cond: [{ $eq: ['$_netSalesAmount', null] }, 1, 0] },
        },
        ...buildHomeCurrencyGroupFields(['netSales']),
      },
    },
    {
      $project: {
        _id: 0,
        customerId: '$_id.customerId',
        ...(separateUnidentified ? { unidentifiedDocumentId: '$_id.unidentifiedDocumentId' } : {}),
        customerName: '$_id.customerName',
        currency: '$_id.currency',
        netSales: {
          $cond: [
            { $gt: ['$missingAmounts', 0] },
            null,
            { $convert: { input: '$netSales', to: 'double', onError: null, onNull: null } },
          ],
        },
        missingAmounts: 1,
        _homeCurrency: buildHomeCurrencyProjection(['netSales'], companyCurrency?.settings.baseCurrency),
      },
    },
  ];
}

async function querySalesRows(
  context: ReportContext,
  startDate: Date,
  endExclusive: Date
): Promise<SourceSalesRow[]> {
  const tableNames = [...new Set(salesCompositeTerms.map(term => term.tableName))];
  const termsByTable = new Map<string, Array<(typeof salesCompositeTerms)[number]>>();
  for (const term of salesCompositeTerms) {
    const terms = termsByTable.get(term.tableName) ?? [];
    terms.push(term);
    termsByTable.set(term.tableName, terms);
  }
  const rulesBySource = await loadReportLogicalRules(context.externalDbs, tableNames);
  const tasks = context.externalDbs.flatMap(externalDb =>
    [...termsByTable].flatMap(([tableName, terms]) => {
      const table = externalDb.tables?.find(candidate => candidate.name === tableName);
      if (!table) return [];

      const rules = rulesBySource.get(String(externalDb._id))?.get(tableName);
      const firstFieldName = terms[0]?.fieldName ?? billingSourceFields.totalAmount;
      assertOrThrow(
        rules,
        500,
        getServerTexts(context.lang).REPORT_OPERAND_NOT_CONFIGURED(
          `${externalDb.name ?? externalDb._id}/${tableName}.${firstFieldName}`
        )
      );
      const model = getReportDynamicModel(externalDb, context.tenantConnection, table);
      return [
        model
          .aggregate<AggregatedSalesRow>(
            buildSalesPipeline(
              externalDb,
              tableName,
              terms,
              rules,
              startDate,
              endExclusive,
              getCompanyCurrencyForSource(context.companySettings, String(externalDb._id)),
              context.companySettings?.consolidatedCustomer === false,
              context.lang
            )
          )
          .exec()
          .then(rows => rows.map(row => ({ ...row, sourceId: String(externalDb._id), tableName }))),
      ];
    })
  );
  return (await Promise.all(tasks)).flat();
}

function makeNativeCurrencyRows(rows: SourceSalesRow[], hierarchies: SalesHierarchies, lang?: string): SalesReportRow[] {
  const buckets = new Map<string, NativeSalesBucket>();
  for (const row of rows) {
    const identity = row.unidentifiedDocumentId != null
      ? `document:${row.tableName}:${String(row.unidentifiedDocumentId)}`
      : row.customerId
        ? `id:${row.customerId}`
        : `name:${normalizeCustomerLookup(row.customerName) ?? ''}`;
    const key = `${row.sourceId}|${identity}|${row.currency}`;
    const bucket = buckets.get(key) ?? {
      sourceId: row.sourceId,
      customerId: row.customerId,
      customerName: row.customerName,
      currency: row.currency,
      netSales: 0,
      hasMissingAmount: false,
      homeCurrencyRows: [],
    };
    if (row.netSales === null || row.missingAmounts > 0) {
      bucket.hasMissingAmount = true;
    } else {
      bucket.netSales += row.netSales;
    }
    bucket.homeCurrencyRows.push({ _homeCurrency: row._homeCurrency });
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .sort((left, right) => compareSalesCustomers(left, right, hierarchies) ||
      left.currency.localeCompare(right.currency))
    .map(row => ({
      currency: normalizeCurrency(row.currency),
      customerName: row.customerName,
      ...salesCustomerHierarchy(row, hierarchies, lang),
      netSales: row.hasMissingAmount ? null : row.netSales,
      _homeCurrency: normalizeReportHomeCurrencyValues(
        sumReportHomeCurrencyRows(row.homeCurrencyRows)!
      ),
    }));
}

async function makeConsolidatedCustomerRows(
  rows: SourceSalesRow[],
  context: ReportContext,
  hierarchies: SalesHierarchies
): Promise<SalesReportRow[]> {
  if (rows.length === 0) return [];
  const sourceIds = new Set(rows.map(row => row.sourceId));
  const customerMaps = new Map(
    await Promise.all(
      context.externalDbs
        .filter(externalDb => sourceIds.has(String(externalDb._id)))
        .map(
          async externalDb =>
            [
              String(externalDb._id),
              await loadCustomerConsolidationMap(externalDb, context.tenantConnection),
            ] as const
        )
    )
  );
  const buckets = new Map<string, ConsolidatedSalesBucket>();

  for (const row of rows) {
    const strictIdentity = context.companySettings?.consolidatedCustomer === true;
    const customerId = normalizeCustomerLookup(row.customerId);
    const group = resolveCustomerConsolidation(
      customerMaps.get(row.sourceId) ?? { byId: new Map(), byName: new Map() },
      row.customerId,
      strictIdentity && customerId ? undefined : row.customerName
    );
    const customerName = group ?? row.customerName;
    const key = strictIdentity
      ? JSON.stringify(group
          ? ['group', normalizeCustomerLookup(group)]
          : [row.sourceId, customerId ? 'id' : 'name', customerId ?? normalizeCustomerLookup(customerName)])
      : normalizeCustomerLookup(customerName) ?? '';
    const bucket = buckets.get(key) ?? {
      customerName,
      sourceId: group ? '' : row.sourceId,
      customerId: group ? null : row.customerId,
      homeCurrencyRows: [],
    };
    if (group || bucket.sourceId !== row.sourceId || bucket.customerId !== row.customerId) {
      bucket.sourceId = '';
      bucket.customerId = null;
    }
    if (row._homeCurrency) bucket.homeCurrencyRows.push({ _homeCurrency: row._homeCurrency });
    buckets.set(key, bucket);
  }

  return [...buckets.values()]
    .sort((left, right) => compareSalesCustomers(left, right, hierarchies))
    .map(row => {
      const homeCurrency = normalizeReportHomeCurrencyValues(
        sumReportHomeCurrencyRows(row.homeCurrencyRows)!
      );
      return {
        currency: context.companySettings?.baseCurrency ?? 'CRC',
        customerName: row.customerName,
        ...salesCustomerHierarchy(row, hierarchies, context.lang),
        netSales: getCompleteHomeCurrencyAmount(homeCurrency, 'netSales'),
        _homeCurrency: homeCurrency,
      };
    });
}

const salesReportStrategy: ReportStrategy<SalesReportFilters, SalesReportRow> = {
  definition: {
    key: billingReportKeys.sales,
    name: salesAliases?.name ?? billingReportKeys.sales,
    endpoint: '/reports/sales/run',
    requiredSourceTable: billingDocuments.invoice.tableName,
    viewFeatures: { pivot: false },
    columns: [
      {
        key: reportColumnKeys.currency,
        label:
          salesAliases?.columns?.[reportColumnKeys.currency] ??
          getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.currency],
      },
      {
        key: reportColumnKeys.customerName,
        label:
          salesAliases?.columns?.[reportColumnKeys.customerName] ??
          getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.customerName],
      },
      {
        key: reportColumnKeys.netSales,
        label:
          salesAliases?.columns?.[reportColumnKeys.netSales] ??
          getServerTexts().REPORT_COLUMN_LABELS[reportColumnKeys.netSales],
        type: 'number',
        format: 'currency',
      },
    ],
    filters: [
      { key: 'startDate', type: 'date', required: true },
      { key: 'endDate', type: 'date', required: true },
    ],
  },

  validateFilters(filters, lang) {
    const validated = validateDateRangeFilters(filters, lang);
    const salesCustomerMode = filters.salesCustomerMode ?? CUSTOMER_CURRENCY_MODE;
    assertOrThrow(
      isSalesCustomerMode(salesCustomerMode),
      400,
      getServerTexts(lang).REPORT_SALES_CUSTOMER_MODE_INVALID
    );
    return { ...validated, salesCustomerMode };
  },

  getAvailableComparisonYears(filters, context) {
    return queryReportAvailableYears(
      context.externalDbs,
      context.tenantConnection,
      [...new Set(salesCompositeTerms.map(term => term.tableName))],
      filters,
      quickBooksDesktopBillingSourceFields,
      context.lang,
      context.companySettings
    );
  },

  async execute(filters, context) {
    const startDate = parseReportDate(filters.startDate, 'startDate', context.lang);
    const endDate = parseReportDate(filters.endDate, 'endDate', context.lang);
    const endExclusive = new Date(endDate);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    const rows = await querySalesRows(context, startDate, endExclusive);
    const sourceIds = new Set(rows.filter(row => row.customerId).map(row => row.sourceId));
    const hierarchies = new Map(await Promise.all(
      context.externalDbs.filter(source => sourceIds.has(String(source._id))).map(async source =>
        [String(source._id), await loadCustomerHierarchy(source, context.tenantConnection)] as const
      )
    ));
    const data =
      filters.salesCustomerMode === CONSOLIDATED_CUSTOMER_MODE &&
      context.companySettings?.consolidatedCustomer !== false
        ? await makeConsolidatedCustomerRows(rows, context, hierarchies)
        : makeNativeCurrencyRows(rows, hierarchies, context.lang);

    return { report: this.definition.key, filters, data };
  },
};

export default salesReportStrategy;
