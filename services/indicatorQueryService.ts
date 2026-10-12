import {
  indicatorExpressions,
  billingSourceFields,
  reportColumnKeys,
  type IExternalDb,
  type BillingTotalsByCurrency,
  type NetSalesTotalsByCurrency,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getReportDynamicModel, loadReportLogicalRules } from '../reports/reportModelUtils.js';
import { buildCurrencyNormalizationExpression } from '../reports/currency.js';
import {
  compileAggregateLogicalRule,
  compileAggregateMongoExpression,
  compileCalculatedField,
  getAggregateOperandKey,
  getAggregateRuleOperands,
} from '../utils/logicalRuleCompiler.js';
import type mongoose from 'mongoose';
export type { BillingTotalsByCurrency, NetSalesTotalsByCurrency } from '@ikxvxn/databi-sharedtypes';

/** Cuenta importes ausentes/no numericos de aliases directos, sin tratar un cero real como error. */
function buildInvalidAmountExpression(amountExpression: ReturnType<typeof compileCalculatedField>) {
  const conversion =
    typeof amountExpression === 'object'
      ? (amountExpression.$convert as { input?: unknown } | undefined)
      : undefined;
  const directField = typeof conversion?.input === 'string' ? conversion.input : undefined;
  if (!directField) return 0;
  return {
    $cond: [
      {
        $eq: [
          { $convert: { input: directField, to: 'double', onError: null, onNull: null } },
          null,
        ],
      },
      1,
      0,
    ],
  };
}

/** Expande operandos por fuente, une sus pipelines y calcula el Composite una vez por moneda.
 * Omite tablas ausentes; rechaza reglas faltantes e importes invalidos con 422 y propaga errores de MongoDB. */
export async function queryIndicatorTotals<TResult extends object = Record<string, number>>(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  expression: string,
  resultKey: string,
  lang?: string
): Promise<Record<string, TResult>> {
  const plan = compileAggregateLogicalRule(expression);
  const operands = getAggregateRuleOperands(plan);
  const rulesBySource = await loadReportLogicalRules(externalDbs, [
    ...new Set(operands.map(operand => operand.tableName)),
  ]);
  const sources = externalDbs.flatMap(externalDb =>
    operands.flatMap(operand => {
      const table = externalDb.tables?.find(candidate => candidate.name === operand.tableName);
      if (!table) return [];
      const rules = rulesBySource.get(String(externalDb._id))!.get(table.name)!;
      assertOrThrow(
        rules.has(operand.fieldName) ||
          table.params?.some(param => param.name === operand.fieldName),
        422,
        getServerTexts(lang).REPORT_OPERAND_NOT_CONFIGURED(
          `${externalDb.name ?? externalDb._id}/${table.name}.${operand.fieldName}`
        ),
        message => new Error(message)
      );
      const model = getReportDynamicModel(externalDb, tenantConnection, table);
      const amountExpression = compileCalculatedField(operand.fieldName, rules, {
        databaseId: String(externalDb._id),
        tableName: table.name,
      });
      const invalidKey = `invalid_${getAggregateOperandKey(operand)}`;
      const pipeline: Array<
        mongoose.PipelineStage.Match | mongoose.PipelineStage.Group | mongoose.PipelineStage.Project
      > = [
        { $match: { [billingSourceFields.date]: { $gte: startDate, $lt: endExclusive } } },
        {
          $group: {
            _id: buildCurrencyNormalizationExpression(
              {
                $ifNull: [
                  `$${billingSourceFields.currencyName}`,
                  `$${billingSourceFields.currencyId}`,
                ],
              },
              lang
            ),
            amount: { $sum: amountExpression },
            invalidAmounts: {
              $sum: buildInvalidAmountExpression(amountExpression),
            },
          },
        },
        {
          $project: {
            _id: 0,
            currency: '$_id',
            [getAggregateOperandKey(operand)]: '$amount',
            [invalidKey]: '$invalidAmounts',
          },
        },
      ];
      return [{ model, pipeline }];
    })
  );
  const first = sources[0];
  if (!first) return {};
  const pipeline: mongoose.PipelineStage[] = [
    ...first.pipeline,
    ...sources.slice(1).map(source => ({
      $unionWith: {
        coll: source.model.collection.name,
        pipeline: source.pipeline,
      },
    })),
    {
      $group: {
        _id: '$currency',
        ...Object.fromEntries(
          operands.map(operand => [
            getAggregateOperandKey(operand),
            { $sum: `$${getAggregateOperandKey(operand)}` },
          ])
        ),
        ...Object.fromEntries(
          operands.map(operand => [
            `invalid_${getAggregateOperandKey(operand)}`,
            { $sum: `$invalid_${getAggregateOperandKey(operand)}` },
          ])
        ),
      },
    },
    {
      $project: {
        _id: 0,
        currency: '$_id',
        ...Object.fromEntries(
          operands.map(operand => [operand.fieldName, `$${getAggregateOperandKey(operand)}`])
        ),
        [resultKey]: compileAggregateMongoExpression(plan),
        invalidAmounts: Object.fromEntries(
          operands.map(operand => [
            getAggregateOperandKey(operand),
            `$invalid_${getAggregateOperandKey(operand)}`,
          ])
        ),
      },
    },
  ];
  const rows = await first.model
    .aggregate<TResult & { currency: string; invalidAmounts: Record<string, number> }>(pipeline)
    .exec();
  for (const row of rows) {
    for (const operand of operands) {
      const invalidCount = row.invalidAmounts[getAggregateOperandKey(operand)];
      assertOrThrow(
        !(invalidCount > 0),
        422,
        getServerTexts(lang).REPORT_INVALID_AMOUNTS(
          `${operand.tableName}.${operand.fieldName}`,
          invalidCount,
          row.currency
        ),
        message => new Error(message)
      );
    }
  }
  return Object.fromEntries(
    rows.map(({ currency, invalidAmounts: _invalidAmounts, ...values }) => [currency, values])
  ) as Record<string, TResult>;
}

/** Ejecuta la formula compartida de facturacion, conservando operandos y total por moneda. */
export async function queryBillingTotals(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  lang?: string
): Promise<Record<string, BillingTotalsByCurrency>> {
  return queryIndicatorTotals<BillingTotalsByCurrency>(
    externalDbs,
    tenantConnection,
    startDate,
    endExclusive,
    indicatorExpressions.billing,
    'totalBilling',
    lang
  );
}

/** Ejecuta ventas netas por moneda, incluidos recibos de venta y notas de credito. */
export async function queryNetSalesTotals(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  lang?: string
): Promise<Record<string, NetSalesTotalsByCurrency>> {
  return queryIndicatorTotals<NetSalesTotalsByCurrency>(
    externalDbs,
    tenantConnection,
    startDate,
    endExclusive,
    indicatorExpressions.netSales,
    reportColumnKeys.netSales,
    lang
  );
}
