import type { LogicalRuleExpression, VirtualParam } from '@ikxvxn/databi-sharedtypes';
import { defaultTablesByExternalDb, quickBooksPublicPriceExpression } from '@ikxvxn/databi-sharedtypes';
import { resolveOriginKey } from './modelUtils.js';

export type LogicalRuleParamDefinition = Required<
  Pick<VirtualParam, 'name' | 'parameterType' | 'expression'>
> & {
  populationMethod: 'logical_rule';
};

export function getSharedLogicalRuleParams(
  typeOfOrigin: string | undefined,
  tableName: string
): LogicalRuleParamDefinition[] {
  const origin = resolveOriginKey(typeOfOrigin);
  if (origin === undefined) return [];

  const suggestion = defaultTablesByExternalDb[origin]?.find(item => item.table === tableName);
  return (suggestion?.defaultParams ?? []).filter(
    (param): param is LogicalRuleParamDefinition =>
      param.populationMethod === 'logical_rule' &&
      typeof param.name === 'string' &&
      typeof param.parameterType === 'string' &&
      typeof param.expression === 'string'
  );
}

export function getCalculatedLogicalRules(
  typeOfOrigin: string | undefined,
  tableName: string,
  virtualParams: ReadonlyArray<{
    name: string;
    populationMethod?: string;
    expression?: LogicalRuleExpression;
  }>
): Map<string, LogicalRuleExpression> {
  const rules = new Map<string, LogicalRuleExpression>(
    getSharedLogicalRuleParams(typeOfOrigin, tableName).map(rule => [rule.name, rule.expression])
  );

  for (const virtualParam of virtualParams) {
    if (virtualParam.populationMethod === 'logical_rule' && virtualParam.expression) {
      rules.set(virtualParam.name, resolveLogicalRuleExpression(
        virtualParam.name, virtualParam.expression, rules.get(virtualParam.name)
      ));
    }
  }

  return rules;
}

export function resolveLogicalRuleExpression(
  name: string,
  stored: LogicalRuleExpression,
  fallback?: LogicalRuleExpression,
): LogicalRuleExpression {
  return name === 'publicPrice' &&
    stored === 'SalesPrice * (1 + clientMargin / 100)' &&
    fallback === quickBooksPublicPriceExpression
    ? fallback
    : stored;
}
