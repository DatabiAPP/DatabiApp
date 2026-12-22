import { defaultTablesByExternalDb, getReportableParamNames } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../../utils/errorHandlerUtils.js';
import { getServerTexts } from '../../i18n/index.js';
import { resolveOriginKey } from '../../utils/modelUtils.js';
import { buildReportSummary } from '../reportSummary.js';
import { getReportDynamicModel, loadCustomerHierarchy } from '../reportModelUtils.js';
import { normalizeCurrency } from '../currency.js';
import { GeoDataCache } from '../../utils/geoDataCache.js';
import type { IGeoRef } from '@ikxvxn/databi-sharedtypes';
import type mongoose from 'mongoose';
import type { ReportStrategy } from '../reportTypes.js';

export type CustomerListReportFilters = Record<string, unknown>;

export interface CustomerListReportRow {
  Id?: string | null;
  Name?: string | null;
  FullName?: string | null;
  IsActive?: boolean | null;
  Phone?: string | null;
  Email?: string | null;
  [key: string]: unknown;
  alias: string | null;
  name: string | null;
  contact: string | null;
  phone: string | null;
  email: string | null;
  currency: string;
  balance: number;
  creditLimit: number;
  available: number;
  location?: (IGeoRef & { provincia?: string; canton?: string; distrito?: string }) | null;
  groupValue?: string;
  rowType?: 'detail' | 'subtotal';
}

function getParamValueExpression(parameterName: string) {
  return `$${parameterName}`;
}

function addGroupSubtotals(
  rows: CustomerListReportRow[],
  labels: { total: string; emptyGroup: string }
): CustomerListReportRow[] {
  const groupedRows: CustomerListReportRow[] = [];
  let currentGroup: string | undefined;
  let currentCurrency: string | undefined;
  let balance = 0;
  let creditLimit = 0;

  const appendSubtotal = () => {
    if (currentGroup === undefined) return;
    groupedRows.push({
      groupValue: currentGroup,
      currency: currentCurrency ?? labels.emptyGroup,
      alias: `${labels.total} ${currentGroup}`,
      name: null,
      contact: null,
      phone: null,
      email: null,
      balance,
      creditLimit,
      available: creditLimit - balance,
      rowType: 'subtotal',
    });
  };

  for (const row of rows) {
    const rowGroup = row.groupValue ?? labels.emptyGroup;
    if (
      currentGroup !== undefined &&
      (rowGroup !== currentGroup || row.currency !== currentCurrency)
    ) {
      appendSubtotal();
      balance = 0;
      creditLimit = 0;
    }
    currentGroup = rowGroup;
    currentCurrency = row.currency;
    balance += row.balance;
    creditLimit += row.creditLimit;
    groupedRows.push({ ...row, rowType: 'detail' });
  }

  appendSubtotal();
  return groupedRows;
}

const customerListReportStrategy: ReportStrategy<CustomerListReportFilters, CustomerListReportRow> =
  {
    definition: {
      key: 'customer-list',
      name: 'customer-list',
      endpoint: '/reports/customer-list/run',
      requiredSourceTable: 'Customer',
      parameterTables: ['Customer'],
      viewFeatures: { totals: false, pivot: false, ranking: false },
      columns: [
        { key: 'Id', label: 'Customer ID' },
        { key: 'Name', label: 'Customer code' },
        { key: 'FullName', label: 'Full name' },
        { key: 'IsActive', label: 'Active', type: 'boolean' },
        { key: 'Phone', label: 'Phone' },
        { key: 'Email', label: 'Billing email' },
        { key: 'currency', label: 'Currency' },
        { key: 'available', label: 'Available', type: 'number', format: 'currency' },
      ],
      filters: [],
    },

    validateFilters(filters) {
      return { ...filters };
    },

    async execute(filters, context) {
      const t = getServerTexts(context.lang);
      const customerTable = context.externalDb.tables.find(table => table.name === 'Customer');
      assertOrThrow(customerTable, 404, t.REPORT_CUSTOMER_TABLE_NOT_FOUND);

      const model = getReportDynamicModel(
        context.externalDb,
        context.tenantConnection,
        customerTable
      );
      const reportableParams = getReportableParamNames(
        resolveOriginKey(context.externalDb.typeOfOrigin),
        'Customer'
      );
      const origin = resolveOriginKey(context.externalDb.typeOfOrigin);
      const customerSchema =
        origin === undefined
          ? undefined
          : defaultTablesByExternalDb[origin]?.find(table => table.table === 'Customer');
      const sourceFields = customerSchema?.fields ?? [];
      const groupBy = typeof filters.groupBy === 'string' ? filters.groupBy : undefined;
      const filterBy =
        filters.filterBy && typeof filters.filterBy === 'object'
          ? (filters.filterBy as Record<string, unknown>)
          : undefined;

      assertOrThrow(
        !groupBy || reportableParams.has(groupBy),
        400,
        t.REPORT_GROUP_PARAMETER_UNAVAILABLE
      );
      if (filterBy) {
        for (const parameterName of Object.keys(filterBy)) {
          assertOrThrow(
            reportableParams.has(parameterName),
            400,
            t.REPORT_FILTER_PARAMETER_UNAVAILABLE
          );
        }
      }

      const match = filterBy
        ? Object.fromEntries(
            Object.entries(filterBy).map(([parameterName, value]) => [
              parameterName,
              { $eq: value },
            ])
          )
        : undefined;
      const numberExpression = (field: string) => ({
        $convert: { input: `$${field}`, to: 'double', onError: 0, onNull: 0 },
      });
      const fixedSourceFields = new Set([
        'FullName',
        'Phone',
        'Email',
        'CurrencyName',
        'Balance',
        'CreditLimit',
      ]);
      const fieldProjection = Object.fromEntries(
        sourceFields
          .filter(field => !field.configurationParam && !fixedSourceFields.has(field.name))
          .map(field => [field.name, { $ifNull: [`$${field.name}`, null] }])
      );
      const physicalFieldNames = new Set(sourceFields.map(field => field.name));
      const defaultParameterNames = customerSchema?.defaultParams
        ?.map(parameter => parameter.name)
        .filter((name): name is string => Boolean(name)) ?? [];
      const configuredParameterNames = (customerTable.params ?? [])
        .filter(parameter => !parameter.configurationParam)
        .map(parameter => parameter.name);
      const allParameterNames = new Set([
        ...reportableParams,
        ...defaultParameterNames,
        ...configuredParameterNames,
      ]);
      const fixedProjectionKeys = new Set([
        '_id',
        'groupValue',
        'alias',
        'name',
        'contact',
        'phone',
        'email',
        'balance',
        'creditLimit',
        'currency',
        'CurrencyId',
        'CurrencyName',
        'CurrencyCode',
        'Id',
        'Name',
        'FullName',
        'IsActive',
        'Phone',
        'Email',
      ]);
      const parameterNames = [...allParameterNames].filter(parameterName => {
        if (fixedProjectionKeys.has(parameterName) || physicalFieldNames.has(parameterName)) {
          return false;
        }

        return ![...allParameterNames].some(
          parentName => parentName !== parameterName && parameterName.startsWith(`${parentName}.`)
        );
      });
      const parameterProjection = Object.fromEntries(
        parameterNames.map(parameterName => [
          parameterName,
          { $ifNull: [`$${parameterName}`, null] },
        ])
      );

      const pipeline = [] as Record<string, unknown>[];
      if (match) pipeline.push({ $match: match });
      pipeline.push({
        $project: {
          _id: 0,
          Id: { $ifNull: ['$Id', null] },
          Name: { $ifNull: ['$Name', null] },
          FullName: { $ifNull: ['$FullName', null] },
          IsActive: { $ifNull: ['$IsActive', null] },
          Phone: { $ifNull: ['$Phone', null] },
          Email: { $ifNull: ['$Email', null] },
          groupValue: groupBy
            ? { $ifNull: [getParamValueExpression(groupBy), t.REPORT_GROUP_EMPTY_VALUE] }
            : null,
          alias: { $ifNull: ['$alias', null] },
          name: { $ifNull: ['$FullName', null] },
          contact: { $ifNull: ['$contact', null] },
          phone: { $ifNull: ['$Phone', null] },
          email: { $ifNull: ['$Email', null] },
          currency: { $ifNull: ['$CurrencyName', { $ifNull: ['$CurrencyCode', '$CurrencyId'] }] },
          balance: numberExpression('Balance'),
          creditLimit: numberExpression('CreditLimit'),
          ...fieldProjection,
          ...parameterProjection,
        },
      });
      pipeline.push({ $set: { available: { $subtract: ['$creditLimit', '$balance'] } } });

      if (groupBy) {
        pipeline.push({ $sort: { groupValue: 1, FullName: 1, Name: 1 } });
      } else {
        pipeline.push({ $sort: { FullName: 1, Name: 1 } });
      }

      const detailRows = await model
        .aggregate<CustomerListReportRow>(pipeline as unknown as mongoose.PipelineStage[])
        .exec();
      const hierarchy = await loadCustomerHierarchy(context.externalDb, context.tenantConnection);
      const geoCache = GeoDataCache.getInstance();
      if (detailRows.some(row => row.location)) await geoCache.ensureLoaded();
      const geoGroupPart =
        groupBy === 'location.provincia'
          ? 'provincia'
          : groupBy === 'location.canton'
          ? 'canton'
          : groupBy === 'location.distrito'
          ? 'distrito'
          : null;
      detailRows.forEach(row => {
        row.currency = normalizeCurrency(row.currency, context.lang);
        if (row.location) {
          const ancestry = geoCache.resolveGeoRefToAncestry(row.location);
          if (ancestry) {
            row.location = {
              ...row.location,
              provincia: ancestry.provincia.nombre,
              canton: ancestry.canton.nombre,
              distrito: ancestry.distrito.nombre,
            };
          }
        }
        if (geoGroupPart) {
          row.groupValue =
            row.location?.[geoGroupPart] ?? row.groupValue ?? t.REPORT_GROUP_EMPTY_VALUE;
        }
      });
      detailRows.sort((left, right) =>
        (groupBy ? String(left.groupValue).localeCompare(String(right.groupValue)) : 0) ||
        hierarchy.compare(left.Id, right.Id) ||
        (geoGroupPart ? left.currency.localeCompare(right.currency) : 0)
      );
      const hierarchicalRows = detailRows.map(row => ({
        ...row, customerHierarchy: hierarchy.label(row.Id, context.lang),
        ...hierarchy.fields(row.Id, String(context.externalDb._id)),
      }));
      const data = groupBy
        ? this.definition.viewFeatures?.totals === false
          ? hierarchicalRows.map(row => ({ ...row, rowType: 'detail' as const }))
          : addGroupSubtotals(hierarchicalRows, {
              total: t.REPORT_GROUP_TOTAL,
              emptyGroup: t.REPORT_GROUP_EMPTY_VALUE,
            })
        : hierarchicalRows;

      return {
        report: this.definition.key,
        filters,
        data,
        summary: buildReportSummary(detailRows, {
          label: t.REPORT_TOTAL_GENERAL,
          numericKeys: ['balance', 'creditLimit', 'available'],
        }),
      };
    },
  };

export default customerListReportStrategy;
