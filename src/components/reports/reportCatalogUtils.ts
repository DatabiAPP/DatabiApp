import type { ClientReportDefinition } from '@/api/reportServices';

import type { ReportAliasDefinition } from '@ikxvxn/databi-sharedtypes';

/** Traduce operandos para presentacion; nunca modifica la formula enviada al servidor. */
function localizeAggregateExpression(
  expression: string,
  operands: Record<string, string> | undefined
): string {
  return expression.replace(
    /\bsum\(\s*[A-Za-z_][A-Za-z0-9_]*\.([A-Za-z_][A-Za-z0-9_]*)\s*\)/g,
    (_match, fieldName: string) => `Σ(${operands?.[fieldName] ?? fieldName})`
  );
}

/** Aplica el locale sin mutar el catalogo. Las sumas simples usan etiqueta Sigma sin tooltip;
 * los Composites conservan la ecuacion localizada y las dependencias originales. */
export function mapReportAliases(
  report: ClientReportDefinition,
  aliases: ReportAliasDefinition | undefined
): ClientReportDefinition {
  return {
    ...report,
    name: aliases?.name ?? report.name,
    columns: report.columns?.map((column) => {
      const label = aliases?.columns?.[column.key] ?? column.label;
      const logicalExpression = column.logicalExpression
        ? localizeAggregateExpression(column.logicalExpression, aliases?.formulaOperands)
        : undefined;
      const isSum = /^sum\(\s*[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*\s*\)$/.test(
        column.logicalExpression ?? ''
      );
      const usesOperandLabel = isSum && Boolean(aliases?.aggregateColumns?.includes(column.key));
      return {
        ...column,
        label: usesOperandLabel ? logicalExpression! : label,
        logicalExpression: isSum ? undefined : logicalExpression,
      };
    }),
    parameters: report.parameters?.map((parameter) => ({
      ...parameter,
      name: aliases?.parameters?.[parameter.key] ?? parameter.name,
    })),
  };
}
