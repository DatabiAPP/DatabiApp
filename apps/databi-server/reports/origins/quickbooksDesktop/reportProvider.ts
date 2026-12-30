import type { ReportDefinition } from '@ikxvxn/databi-sharedtypes';
import {
  billingReportKeys,
  billingDocuments,
  billingSourceFields,
  defaultTablesByExternalDb,
  getGeneralInfoSchema,
  getReportableParamNames,
  getTableAliasEntry,
  isNumericParameterType,
  isPivotableParameterType,
  sumReportField,
} from '@ikxvxn/databi-sharedtypes';
import { getCalculatedLogicalRules } from '../../../utils/logicalRuleMetadata.js';
import { getServerTexts } from '../../../i18n/index.js';
import { assertOrThrow } from '../../../utils/errorHandlerUtils.js';
import { resolveOriginKey } from '../../../utils/modelUtils.js';
import {
  compileAggregateLogicalRule,
  getAggregateRuleOperands,
  getAggregateSignedOperands,
} from '../../../utils/logicalRuleCompiler.js';
import type { ReportProvider, ReportStrategy } from '../../reportTypes.js';
import invoiceReportStrategy from '../../strategies/invoiceReportStrategy.js';
import totalBillingReportStrategy from '../../strategies/totalBillingReportStrategy.js';
import salesReportStrategy, { salesCompositeTerms } from '../../strategies/salesReportStrategy.js';
import billingPaymentsByCustomerReportStrategy, {
  billingPaymentsExpression,
} from '../../strategies/billingPaymentsByCustomerReportStrategy.js';
import { paymentTableCandidates } from './homeCurrency.js';
import customerListReportStrategy from '../../strategies/customerListReportStrategy.js';
import accountsReceivableAgingReportStrategy from '../../strategies/accountsReceivableAgingReportStrategy.js';
import customersWithoutSalesReportStrategy from '../../strategies/customersWithoutSalesReportStrategy.js';
import itemListReportStrategy from '../../strategies/itemListReportStrategy.js';
import itemCostsReportStrategy from '../../strategies/itemCostsReportStrategy.js';
import itemsWithoutSalesReportStrategy from '../../strategies/itemsWithoutSalesReportStrategy.js';

const reportStrategies: Record<string, ReportStrategy<Record<string, unknown>, unknown>> = {
  [invoiceReportStrategy.definition.key]: invoiceReportStrategy,
  [totalBillingReportStrategy.definition.key]: totalBillingReportStrategy,
  [salesReportStrategy.definition.key]: salesReportStrategy,
  [billingPaymentsByCustomerReportStrategy.definition.key]: billingPaymentsByCustomerReportStrategy,
  [customerListReportStrategy.definition.key]: customerListReportStrategy,
  [accountsReceivableAgingReportStrategy.definition.key]: accountsReceivableAgingReportStrategy,
  [customersWithoutSalesReportStrategy.definition.key]: customersWithoutSalesReportStrategy,
  [itemListReportStrategy.definition.key]: itemListReportStrategy,
  [itemCostsReportStrategy.definition.key]: itemCostsReportStrategy,
  [itemsWithoutSalesReportStrategy.definition.key]: itemsWithoutSalesReportStrategy,
};

function withCustomerHierarchy(definition: ReportDefinition, lang?: string): ReportDefinition {
  if (!hierarchyReports.has(definition.key) || !definition.columns) return definition;
  return {
    ...definition,
    columns: [{
      key: 'customerHierarchy', label: getServerTexts(lang).CUSTOMER_HIERARCHY_COLUMN, type: 'string',
    }, ...definition.columns],
  };
}

function getReportCatalog(lang?: string): ReportDefinition[] {
  return Object.values(reportStrategies).map(({ definition: original }) => {
    const definition = withCustomerHierarchy(original, lang);
    return {
      ...definition,
      columns: definition.columns?.map(column => {
        if (!column.logicalExpression) return column;
        const operands = getAggregateRuleOperands(
          compileAggregateLogicalRule(column.logicalExpression)
        );
        const dependsOn = operands.flatMap(operand => {
          const expression = sumReportField(operand.tableName, operand.fieldName);
          const dependency = definition.columns?.find(
            candidate => candidate.logicalExpression === expression
          );
          assertOrThrow(
            dependency,
            500,
            getServerTexts(lang).REPORT_MISSING_OPERAND_COLUMN(expression)
          );
          return dependency.key === column.key ? [] : [dependency.key];
        });
        return { ...column, dependsOn };
      }),
    };
  });
}

const hierarchyReports = new Set([
  billingReportKeys.invoices, billingReportKeys.sales, 'customer-list',
  'billing-payments-by-customer', 'accounts-receivable-aging', 'customers-without-sales',
]);

const customerReportColumnSourceFields: Record<string, string> = {
  Id: 'Id',
  Name: 'Name',
  FullName: 'FullName',
  IsActive: 'IsActive',
  name: 'FullName',
  contact: 'contact',
  phone: 'Phone',
  email: 'Email',
  balance: 'Balance',
  creditLimit: 'CreditLimit',
  currency: 'CurrencyName',
};
const customerReportColumnKeysBySourceField: Record<string, string> = {
  Balance: 'balance',
  CreditLimit: 'creditLimit',
  CurrencyName: 'currency',
};
const itemReportColumnSourceFields: Record<string, string> = {
  code: 'Name',
  salesDescription: 'SalesDesc',
  price: 'SalesPrice',
  availableQuantity: 'QuantityOnHand',
  suggestedPrice: 'publicPrice',
  iva: 'SalesTaxCodeName',
};
const itemReportColumnKeysBySourceField: Record<string, string> = Object.fromEntries(
  Object.entries(itemReportColumnSourceFields).map(([key, field]) => [field, key])
);
const reportsWithCustomerRows = new Set([
  billingReportKeys.invoices,
  'billing-payments-by-customer',
  'accounts-receivable-aging',
]);
const defaultInvoiceExpression = 'Subtotal + SalesTaxTotal';

async function enrichReportCatalog(
  reports: ReportDefinition[],
  externalDb: import('@ikxvxn/databi-sharedtypes').IExternalDb,
  virtualParameters: Array<{
    name: string;
    tableName: string;
    parameterType?: string;
    populationMethod?: string;
    expression?: string;
  }>,
  lang?: string
): Promise<ReportDefinition[]> {
  const origin = resolveOriginKey(externalDb.typeOfOrigin);
  assertOrThrow(origin !== undefined, 400, getServerTexts(lang).ERR_ORIGIN_NOT_SUPPORTED);
  const persistedByTableAndName = new Map(
    virtualParameters.map(param => [`${param.tableName}:${param.name}`, param])
  );
  const invoiceExpression =
    getCalculatedLogicalRules(
      externalDb.typeOfOrigin,
      'Invoice',
      virtualParameters.filter(parameter => parameter.tableName === 'Invoice')
    ).get(billingDocuments.invoice.amountField) ?? defaultInvoiceExpression;
  const formatCalculatedExpression = (expression: string, tableName?: string, aggregate = true) => {
    const formatted = expression.replace(
      /\b[A-Za-z_][A-Za-z0-9_]*\b/g,
      fieldName => `{${tableName ? `${tableName}.` : ''}${fieldName}}`
    );
    return aggregate ? `Σ(${formatted})` : formatted;
  };
  const invoiceFormula = formatCalculatedExpression(invoiceExpression);
  const billingFormula = getAggregateSignedOperands(
    compileAggregateLogicalRule(billingPaymentsExpression)
  )
    .map((term, index) => {
      const defaultDocument = Object.values(billingDocuments).find(
        document => document.tableName === term.tableName && document.amountField === term.fieldName
      );
      const expression =
        getCalculatedLogicalRules(
          externalDb.typeOfOrigin,
          term.tableName,
          virtualParameters.filter(parameter => parameter.tableName === term.tableName)
        ).get(term.fieldName) ??
        defaultDocument?.expression ??
        term.fieldName;
      const prefix = term.sign === -1 ? '− ' : index === 0 ? '' : '+ ';
      return `${prefix}${formatCalculatedExpression(expression)}`;
    })
    .join(' ');
  const salesDocumentSigns = new Map<string, 1 | -1>();
  for (const term of salesCompositeTerms) {
    if (!salesDocumentSigns.has(term.tableName)) {
      salesDocumentSigns.set(term.tableName, term.sign);
    }
  }
  const salesFormula = [...salesDocumentSigns]
    .map(([tableName, sign], index) => {
      const prefix = index === 0 ? (sign === -1 ? '− ' : '') : sign === -1 ? ' − ' : ' + ';
      return `${prefix}Σ({${tableName}.${billingSourceFields.subtotal}})`;
    })
    .join('');
  const publicPriceFormula = getCalculatedLogicalRules(
    externalDb.typeOfOrigin,
    'Items',
    virtualParameters.filter(parameter => parameter.tableName === 'Items'),
  ).get('publicPrice');

  return reports.map(report => {
    const formulaDescription =
      report.key === 'billing-payments-by-customer'
        ? billingFormula
        : report.key === 'sales'
        ? salesFormula
        : report.key === 'invoices'
        ? invoiceFormula
        : report.key === 'item-list'
        ? publicPriceFormula
        : undefined;
    const formulaColumn =
      report.key === 'billing-payments-by-customer'
        ? 'totalBilling'
        : report.key === 'sales'
        ? 'netSales'
        : report.key === 'invoices'
        ? 'total'
        : report.key === 'item-list'
        ? 'suggestedPrice'
        : undefined;
    if (formulaDescription && formulaColumn) {
      report = {
        ...report,
        columns: report.columns?.map(column =>
          column.key === formulaColumn
            ? { ...column, description: formulaDescription }
            : report.key === 'billing-payments-by-customer' &&
              column.key === 'paymentRelationPercentage'
            ? {
                ...column,
                description: getServerTexts(lang).REPORT_PAYMENT_RATE_DESCRIPTION,
              }
            : column
        ),
      };
    }
    const tableNames = report.parameterTables ?? [];
    const listingTable =
      report.key === 'customer-list'
        ? 'Customer'
        : report.key === 'item-list'
        ? 'Items'
        : undefined;
    const sourceFieldByColumn =
      listingTable === 'Customer' ? customerReportColumnSourceFields : itemReportColumnSourceFields;
    const columnKeyBySourceField =
      listingTable === 'Customer'
        ? customerReportColumnKeysBySourceField
        : itemReportColumnKeysBySourceField;
    const listingAliases = listingTable
      ? getTableAliasEntry(origin, listingTable, lang)
      : undefined;
    const reportWithAliases: ReportDefinition =
      listingTable && report.columns
        ? {
            ...report,
            columns: report.columns.map(column => ({
              ...column,
              label:
                listingAliases?.fields?.[sourceFieldByColumn[column.key] ?? column.key] ??
                listingAliases?.paramAliases?.[sourceFieldByColumn[column.key] ?? column.key] ??
                column.label,
            })),
          }
        : report;
    if (tableNames.length === 0) return { ...reportWithAliases, parameters: [] };

    const parameters = tableNames.flatMap(tableName => {
      const table = defaultTablesByExternalDb[origin].find(item => item.table === tableName);
      const aliases = getTableAliasEntry(origin, tableName, lang)?.paramAliases ?? {};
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
          const parameterName =
            name === 'consolidatedCustomer'
              ? 'Cliente Consolidado'
              : aliases[name] ??
                (name.startsWith('location.')
                  ? name.replace('location.', '').replace(/^./, value => value.toUpperCase())
                  : name);
          return {
            key: name,
            name: parameterName,
            type,
            tableName,
            pivotable: isPivotableParameterType(type),
          };
        });
    });

    let columns = reportWithAliases.columns ?? [];
    if (listingTable) {
      const listingSchema = defaultTablesByExternalDb[origin].find(
        item => item.table === listingTable
      );
      const sourceTable = externalDb.tables?.find(item => item.name === listingTable);
      const columnKeys = new Set(columns.map(column => column.key));
      const listingFields = (listingSchema?.fields ?? [])
        .filter(field => !field.configurationParam)
        .flatMap(field => {
          const key = columnKeyBySourceField[field.name] ?? field.name;
          if (columnKeys.has(key)) return [];
          columnKeys.add(key);
          const format = isNumericParameterType(field.type ?? '')
            ? field.name === 'Balance' || field.name === 'CreditLimit'
              ? ('currency' as const)
              : ('number' as const)
            : undefined;
          return [
            {
              key,
              label: listingAliases?.fields?.[field.name] ?? field.name,
              type: field.type,
              ...(format ? { format } : {}),
            },
          ];
        });
      const defaultParams = listingSchema?.defaultParams ?? [];
      const configuredParams = (sourceTable?.params ?? []).filter(
        parameter => !parameter.configurationParam
      );
      const configurationNames = new Set(
        (sourceTable?.params ?? [])
          .filter(parameter => parameter.configurationParam)
          .map(parameter => parameter.name)
      );
      const listingVirtualParams = virtualParameters.filter(
        parameter => parameter.tableName === listingTable
      );
      const physicalFieldNames = new Set((listingSchema?.fields ?? []).map(field => field.name));
      const parameterNames = new Set([
        ...defaultParams.flatMap(parameter => (parameter.name ? [parameter.name] : [])),
        ...configuredParams
          .map(parameter => parameter.name)
          .filter(name => !physicalFieldNames.has(name)),
        ...listingVirtualParams
          .map(parameter => parameter.name)
          .filter(name => !physicalFieldNames.has(name) && !configurationNames.has(name)),
        ...parameters
          .filter(parameter => parameter.tableName === listingTable)
          .map(parameter => parameter.key),
      ]);
      if ([...parameterNames].some(name => name.startsWith('location.'))) {
        parameterNames.delete('location');
      }
      const paramAliases = listingAliases?.paramAliases ?? {};
      const parameterColumns = [...parameterNames].flatMap(name => {
        const key = columnKeyBySourceField[name] ?? name;
        if (columnKeys.has(key)) return [];
        columnKeys.add(key);
        const configured = configuredParams.find(parameter => parameter.name === name);
        const persisted = listingVirtualParams.find(parameter => parameter.name === name);
        const defaultParam = defaultParams.find(parameter => parameter.name === name);
        const type =
          persisted?.parameterType ?? defaultParam?.parameterType ?? configured?.type ?? 'text';
        return [
          {
            key,
            label: paramAliases[name] ?? name,
            type,
            ...(isNumericParameterType(type) ? { format: 'number' as const } : {}),
          },
        ];
      });
      columns = [...columns, ...listingFields, ...parameterColumns];
    }

    if (
      reportsWithCustomerRows.has(report.key) &&
      (externalDb.tables ?? []).some(table => table.name === 'Customer')
    ) {
      const customerTable = defaultTablesByExternalDb[origin].find(
        item => item.table === 'Customer'
      );
      const consolidatedParam = customerTable?.defaultParams?.find(
        param => param.name === 'consolidatedCustomer'
      );
      const persisted = persistedByTableAndName.get('Customer:consolidatedCustomer');
      if (
        consolidatedParam &&
        !parameters.some(parameter => parameter.key === 'consolidatedCustomer')
      ) {
        const type = persisted?.parameterType ?? consolidatedParam.parameterType ?? 'text';
        parameters.push({
          key: 'consolidatedCustomer',
          name: 'Cliente Consolidado',
          type,
          tableName: 'Customer',
          pivotable: isPivotableParameterType(type),
        });
      }
    }

    return { ...reportWithAliases, columns, parameters };
  });
}

function getReportCatalogForTables(
  tableNames: Iterable<string>,
  lang?: string,
  selectedTableNames: Iterable<string> = tableNames
) {
  const availableTables = new Set(tableNames);
  const selectedTables = new Set(selectedTableNames);
  return getReportCatalog(lang).filter(
    report =>
      (!report.requiredSourceTable || availableTables.has(report.requiredSourceTable)) &&
      (report.requiredSourceTables ?? []).every(tableName => availableTables.has(tableName)) &&
      (report.key !== 'billing-payments-by-customer' ||
        (selectedTables.has('Invoice') &&
          paymentTableCandidates.some(tableName => selectedTables.has(tableName))))
  );
}

export const quickBooksDesktopReportProvider: ReportProvider = {
  getReportStrategy(reportKey, lang) {
    const strategy = reportStrategies[reportKey];
    assertOrThrow(strategy, 404, getServerTexts(lang).REPORT_NOT_FOUND);
    const definition = withCustomerHierarchy(strategy.definition, lang);
    return definition === strategy.definition ? strategy : { ...strategy, definition };
  },
  getReportCatalog,
  getReportCatalogForTables,
  getCatalogEnrichmentTables(reports) {
    return reports.some(
      report => report.key === billingPaymentsByCustomerReportStrategy.definition.key
    )
      ? getAggregateRuleOperands(compileAggregateLogicalRule(billingPaymentsExpression)).map(
          operand => operand.tableName
        )
      : [];
  },
  enrichReportCatalog,
};
