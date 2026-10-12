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
import { sumReportField } from '@ikxvxn/databi-sharedtypes';
import {
  compileAggregateLogicalRule,
  getAggregateRuleOperands,
} from '../utils/logicalRuleCompiler.js';
/** Registro por clave publica; cada Strategy declara filtros, columnas y calculo. */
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

/** Resuelve una Strategy por clave; rechaza con 404 las claves no registradas. */
export function getReportStrategy(reportKey: string, lang?: string) {
  const strategy = reportStrategies[reportKey];
  assertOrThrow(strategy, 404, getServerTexts(lang).REPORT_NOT_FOUND);
  return strategy;
}

/** Deriva dependencias del Composite; rechaza catalogos sin columnas para sus operandos. */
export function getReportCatalog(lang?: string) {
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

/** Filtra el catalogo por tablas disponibles, conservando los requisitos de cada Strategy. */
export function getReportCatalogForTables(tableNames: Iterable<string>, lang?: string) {
  const availableTables = new Set(tableNames);
  return getReportCatalog(lang).filter(
    report =>
      (!report.requiredSourceTable || availableTables.has(report.requiredSourceTable)) &&
      (report.requiredSourceTables ?? []).every(tableName => availableTables.has(tableName))
  );
}
