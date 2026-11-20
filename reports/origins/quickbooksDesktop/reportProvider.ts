import type { ReportDefinition } from '@ikxvxn/databi-sharedtypes';
import {
  billingReportKeys,
  billingDocuments,
  defaultTablesByExternalDb,
  getGeneralInfoSchema,
  getReportableParamNames,
  getTableAliasEntry,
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
} from '../../../utils/logicalRuleCompiler.js';
import type { ReportProvider, ReportStrategy } from '../../reportTypes.js';
import invoiceReportStrategy from '../../strategies/invoiceReportStrategy.js';
import totalBillingReportStrategy from '../../strategies/totalBillingReportStrategy.js';
import salesReportStrategy from '../../strategies/salesReportStrategy.js';
import billingPaymentsByCustomerReportStrategy from '../../strategies/billingPaymentsByCustomerReportStrategy.js';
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

function getReportCatalog(lang?: string): ReportDefinition[] {
  return Object.values(reportStrategies).map(({ definition }) => ({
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
  }));
}

const customerReportColumnSourceFields: Record<string, string> = {
  name: 'FullName',
  contact: 'contact',
  phone: 'Phone',
  email: 'Email',
  balance: 'Balance',
  creditLimit: 'CreditLimit',
};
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
  const invoiceFormula = `Σ(${invoiceExpression.replace(
    /\b[A-Za-z_][A-Za-z0-9_]*\b/g,
    fieldName => `{${fieldName}}`
  )})`;

  return reports.map(report => {
    const invoiceTotalKey =
      report.key === 'invoices'
        ? 'total'
        : report.key === 'billing-payments-by-customer'
        ? 'totalBilling'
        : undefined;
    if (invoiceTotalKey) {
      report = {
        ...report,
        columns: report.columns?.map(column =>
          column.key === invoiceTotalKey ? { ...column, description: invoiceFormula } : column
        ),
      };
    }
    const tableNames = report.parameterTables ?? [];
    const reportWithAliases: ReportDefinition =
      report.key === 'customer-list' && report.columns
        ? {
            ...report,
            columns: report.columns.map(column => ({
              ...column,
              label:
                getTableAliasEntry(origin, 'Customer', lang)?.fields?.[
                  customerReportColumnSourceFields[column.key] ?? ''
                ] ?? column.label,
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

    return { ...reportWithAliases, parameters };
  });
}

function getReportCatalogForTables(tableNames: Iterable<string>, lang?: string) {
  const availableTables = new Set(tableNames);
  return getReportCatalog(lang).filter(
    report =>
      (!report.requiredSourceTable || availableTables.has(report.requiredSourceTable)) &&
      (report.requiredSourceTables ?? []).every(tableName => availableTables.has(tableName))
  );
}

export const quickBooksDesktopReportProvider: ReportProvider = {
  getReportStrategy(reportKey, lang) {
    const strategy = reportStrategies[reportKey];
    assertOrThrow(strategy, 404, getServerTexts(lang).REPORT_NOT_FOUND);
    return strategy;
  },
  getReportCatalog,
  getReportCatalogForTables,
  enrichReportCatalog,
};
