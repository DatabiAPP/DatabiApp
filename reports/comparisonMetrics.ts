export type ComparisonMetricFormula = 'difference' | 'percentageChange';

export interface ComparisonMetricDefinition {
  key: string;
  currentKey: string;
  comparedKey: string;
  formula: ComparisonMetricFormula;
}

interface ComparisonMetricValues {
  current: unknown;
  compared: unknown;
}

function toFiniteNumber(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function evaluateComparisonMetric(
  formula: ComparisonMetricFormula,
  values: ComparisonMetricValues
): number | null {
  const current = toFiniteNumber(values.current);
  const compared = toFiniteNumber(values.compared);

  if (formula === 'difference') return current - compared;
  if (compared === 0) return current === 0 ? 0 : null;
  return ((current - compared) / compared) * 100;
}

export function evaluateComparisonMetrics(
  definitions: ComparisonMetricDefinition[],
  values: Record<string, unknown>
): Record<string, number | null> {
  return Object.fromEntries(
    definitions.map(definition => [
      definition.key,
      evaluateComparisonMetric(definition.formula, {
        current: values[definition.currentKey],
        compared: values[definition.comparedKey],
      }),
    ])
  );
}
