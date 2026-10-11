import invoiceReportStrategy from './strategies/invoiceReportStrategy.js';
import totalBillingReportStrategy from './strategies/totalBillingReportStrategy.js';
import salesReportStrategy from './strategies/salesReportStrategy.js';
import billingPaymentsByCustomerReportStrategy from './strategies/billingPaymentsByCustomerReportStrategy.js';
import customerListReportStrategy from './strategies/customerListReportStrategy.js';
import accountsReceivableAgingReportStrategy from './strategies/accountsReceivableAgingReportStrategy.js';
import customersWithoutSalesReportStrategy from './strategies/customersWithoutSalesReportStrategy.js';
import itemListReportStrategy from './strategies/itemListReportStrategy.js';
import itemCostsReportStrategy from './strategies/itemCostsReportStrategy.js';
import itemsWithoutSalesReportStrategy from './strategies/itemsWithoutSalesReportStrategy.js';
import type { ReportStrategy } from './reportTypes.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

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

export function getReportStrategy(reportKey: string, lang?: string) {
  const strategy = reportStrategies[reportKey];
  assertOrThrow(strategy, 404, getServerTexts(lang).REPORT_NOT_FOUND);
  return strategy;
}

export function getReportCatalog() {
  return Object.values(reportStrategies).map(strategy => strategy.definition);
}

export function getReportCatalogForTables(tableNames: Iterable<string>) {
  const availableTables = new Set(tableNames);
  return getReportCatalog().filter(
    report =>
      (!report.requiredSourceTable || availableTables.has(report.requiredSourceTable)) &&
      (report.requiredSourceTables ?? []).every(tableName => availableTables.has(tableName))
  );
}
