import {
  indicatorExpressions,
  reportColumnKeys,
  type ReportHomeCurrencyValues,
  type IExternalDb,
  type BillingTotalsByCurrency,
  type NetSalesTotalsByCurrency,
  type CompanyAdvancedSettings,
} from '@ikxvxn/databi-sharedtypes';
import { getServerTexts } from '../i18n/index.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getReportDynamicModel, loadReportLogicalRules } from '../reports/reportModelUtils.js';
import {
  buildCompanyCurrencyExpressions,
  buildCurrencyNormalizationExpression,
  getCompanyCurrencyForSource,
} from '../reports/currency.js';
import {
  homeCurrencyFailureReason,
  normalizeReportHomeCurrencyValues,
} from '../reports/homeCurrency.js';
import {
  compileAggregateLogicalRule,
  compileAggregateMongoExpression,
  compileCalculatedField,
  getAggregateOperandKey,
  getAggregateRuleOperands,
  type AggregateRuleExpression,
} from '../utils/logicalRuleCompiler.js';
import type mongoose from 'mongoose';
import type { BillingSourceFields, HomeCurrencyAmountValuator } from '../reports/reportTypes.js';
export type { BillingTotalsByCurrency, NetSalesTotalsByCurrency } from '@ikxvxn/databi-sharedtypes';

function getHomeAggregateOperandKey(operand: { tableName: string; fieldName: string }) {
  return getAggregateOperandKey({
    tableName: operand.tableName,
    fieldName: `${operand.fieldName}__home`,
  });
}

function getHomeAggregateExpression(expression: AggregateRuleExpression): AggregateRuleExpression {
  if (typeof expression === 'number') return expression;
  if (expression.kind === 'sum') {
    return { ...expression, fieldName: `${expression.fieldName}__home` };
  }
  if (expression.kind === 'unary') {
    return { ...expression, argument: getHomeAggregateExpression(expression.argument) };
  }
  return {
    ...expression,
    left: getHomeAggregateExpression(expression.left),
    right: getHomeAggregateExpression(expression.right),
  };
}

function supportsPartialTotal(expression: AggregateRuleExpression): boolean {
  // Solo sumas y restas permiten excluir operandos sin inventar ratios ni productos parciales.
  if (typeof expression === 'number' || expression.kind === 'sum') return true;
  if (expression.kind === 'unary') return supportsPartialTotal(expression.argument);
  return (
    (expression.operator === '+' || expression.operator === '-') &&
    supportsPartialTotal(expression.left) &&
    supportsPartialTotal(expression.right)
  );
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
  sourceFields: BillingSourceFields,
  valueHomeCurrencyAmount: HomeCurrencyAmountValuator,
  lang?: string,
  companySettings?: CompanyAdvancedSettings
): Promise<Record<string, TResult & { _homeCurrency: ReportHomeCurrencyValues }>> {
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
        ...sourceFields.amountCompilation,
      });
      const invalidKey = `invalid_${getAggregateOperandKey(operand)}`;
      const homeKey = getHomeAggregateOperandKey(operand);
      const invalidHomeKey = `invalid_${homeKey}`;
      const homeFailureKey = `failure_${homeKey}`;
      const currencyInput = { $ifNull: [`$${sourceFields.currencyName}`, `$${sourceFields.currencyId}`] };
      const normalizedCurrency = buildCurrencyNormalizationExpression(currencyInput, lang);
      const companyCurrency = getCompanyCurrencyForSource(companySettings, String(externalDb._id));
      const expressions = companyCurrency
        ? buildCompanyCurrencyExpressions(currencyInput, companyCurrency.settings, lang)
        : undefined;
      const currencyExpression = expressions?.currency ?? normalizedCurrency;
      const homeValuation = valueHomeCurrencyAmount(
        table.name,
        amountExpression,
        currencyExpression,
        undefined,
        companyCurrency
          ? {
              baseCurrency: companyCurrency.settings.baseCurrency,
              sourceHomeCurrency: companyCurrency.sourceHomeCurrency,
              currencyWasLinked: { $ne: [normalizedCurrency, currencyExpression] },
            }
          : undefined
      );
      // Como en QuickBooks: valorar cada documento con su tasa antes de sumar; el signo lo da el plan.
      const pipeline: mongoose.PipelineStage[] = [
        { $match: { [sourceFields.date]: { $gte: startDate, $lt: endExclusive } } },
        ...(expressions ? [{ $match: { $expr: expressions.allowed } }] : []),
        {
          $addFields: {
            __databiCurrency: currencyExpression,
            __databiHomeAmount: homeValuation.value,
            __databiHomeFailure: homeValuation.failureReason,
          },
        },
        {
          $group: {
            _id: '$__databiCurrency',
            amount: { $sum: amountExpression },
            invalidAmounts: {
              $sum: { $cond: [{ $eq: [amountExpression, null] }, 1, 0] },
            },
            validAmounts: { $sum: { $cond: [{ $ne: [amountExpression, null] }, 1, 0] } },
            homeAmount: { $sum: '$__databiHomeAmount' },
            validHomeAmounts: { $sum: { $cond: [{ $ne: ['$__databiHomeAmount', null] }, 1, 0] } },
            invalidHomeAmounts: {
              $sum: { $cond: [{ $eq: ['$__databiHomeAmount', null] }, 1, 0] },
            },
            homeFailure: {
              $max: {
                $cond: [{ $eq: ['$__databiHomeAmount', null] }, '$__databiHomeFailure', 0],
              },
            },
          },
        },
        {
          $project: {
            _id: 0,
            currency: '$_id',
            [getAggregateOperandKey(operand)]: '$amount',
            [invalidKey]: '$invalidAmounts',
            [`valid_${getAggregateOperandKey(operand)}`]: '$validAmounts',
            [`valid_${homeKey}`]: '$validHomeAmounts',
            [homeKey]: '$homeAmount',
            [invalidHomeKey]: '$invalidHomeAmounts',
            [homeFailureKey]: '$homeFailure',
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
    ...sources.slice(1).map(
      source =>
        ({
          $unionWith: {
            coll: source.model.collection.name,
            pipeline: source.pipeline,
          },
        } as unknown as mongoose.PipelineStage)
    ),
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
        ...Object.fromEntries(
          operands.flatMap(operand => {
            const homeKey = getHomeAggregateOperandKey(operand);
            return [
              [homeKey, { $sum: `$${homeKey}` }],
              [`valid_${homeKey}`, { $sum: `$valid_${homeKey}` }],
              [
                `valid_${getAggregateOperandKey(operand)}`,
                { $sum: `$valid_${getAggregateOperandKey(operand)}` },
              ],
              [`invalid_${homeKey}`, { $sum: `$invalid_${homeKey}` }],
              [`failure_${homeKey}`, { $max: `$failure_${homeKey}` }],
            ];
          })
        ),
      },
    },
    {
      $project: {
        _id: 0,
        currency: '$_id',
        ...Object.fromEntries(
          operands.map(operand => [
            operand.fieldName,
            {
              $convert: {
                input: `$${getAggregateOperandKey(operand)}`,
                to: 'double',
                onError: null,
                onNull: null,
              },
            },
          ])
        ),
        [resultKey]: compileAggregateMongoExpression(plan),
        _homeCurrency: {
          currency: companySettings?.baseCurrency ?? 'CRC',
          values: {
            ...Object.fromEntries(
              operands.map(operand => {
                const homeKey = getHomeAggregateOperandKey(operand);
                const invalidHomeKey = `invalid_${homeKey}`;
                return [
                  operand.fieldName,
                  {
                    $cond: [
                      {
                        $and: [
                          { $gt: [`$${invalidHomeKey}`, 0] },
                          { $eq: [`$valid_${homeKey}`, 0] },
                        ],
                      },
                      null,
                      { $toString: { $ifNull: [`$${homeKey}`, 0] } },
                    ],
                  },
                ];
              })
            ),
            [resultKey]: {
              $cond: [
                supportsPartialTotal(plan)
                  ? {
                      $and: [
                        {
                          $eq: [
                            {
                              $add: operands.map(
                                operand => `$valid_${getHomeAggregateOperandKey(operand)}`
                              ),
                            },
                            0,
                          ],
                        },
                        {
                          $gt: [
                            {
                              $add: operands.map(
                                operand => `$invalid_${getHomeAggregateOperandKey(operand)}`
                              ),
                            },
                            0,
                          ],
                        },
                      ],
                    }
                  : {
                      $or: operands.map(operand => ({
                        $gt: [`$invalid_${getHomeAggregateOperandKey(operand)}`, 0],
                      })),
                    },
                null,
                {
                  $convert: {
                    input: compileAggregateMongoExpression(
                      getHomeAggregateExpression(plan),
                      'decimal'
                    ),
                    to: 'string',
                    onError: null,
                    onNull: null,
                  },
                },
              ],
            },
          },
          reasons: {
            ...Object.fromEntries(
              operands.map(operand => {
                const homeKey = getHomeAggregateOperandKey(operand);
                return [
                  operand.fieldName,
                  {
                    $cond: [
                      { $gt: [`$invalid_${homeKey}`, 0] },
                      homeCurrencyFailureReason(`$failure_${homeKey}`),
                      '$$REMOVE',
                    ],
                  },
                ];
              })
            ),
            [resultKey]: {
              $cond: [
                {
                  $or: operands.map(operand => ({
                    $gt: [`$invalid_${getHomeAggregateOperandKey(operand)}`, 0],
                  })),
                },
                homeCurrencyFailureReason({
                  $max: operands.map(operand => `$failure_${getHomeAggregateOperandKey(operand)}`),
                }),
                '$$REMOVE',
              ],
            },
          },
        },
        validAmounts: Object.fromEntries(
          operands.map(operand => [
            getAggregateOperandKey(operand),
            `$valid_${getAggregateOperandKey(operand)}`,
          ])
        ),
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
    .aggregate<
      TResult & {
        currency: string;
        invalidAmounts: Record<string, number>;
        validAmounts: Record<string, number>;
        _homeCurrency: ReportHomeCurrencyValues;
      }
    >(pipeline)
    .exec();
  for (const row of rows) {
    for (const operand of operands) {
      const invalidCount = row.invalidAmounts[getAggregateOperandKey(operand)];
      assertOrThrow(
        !(invalidCount > 0 && row.validAmounts[getAggregateOperandKey(operand)] === 0),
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
    rows.map(
      ({
        currency,
        invalidAmounts: _invalidAmounts,
        validAmounts: _validAmounts,
        _homeCurrency,
        ...values
      }) => [
        currency,
        {
          ...values,
          _homeCurrency: normalizeReportHomeCurrencyValues(_homeCurrency),
        },
      ]
    )
  ) as Record<string, TResult & { _homeCurrency: ReportHomeCurrencyValues }>;
}

/** Ejecuta la formula compartida de facturacion, conservando operandos y total por moneda. */
export async function queryBillingTotals(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  sourceFields: BillingSourceFields,
  valueHomeCurrencyAmount: HomeCurrencyAmountValuator,
  lang?: string,
  companySettings?: CompanyAdvancedSettings
): Promise<Record<string, BillingTotalsByCurrency & { _homeCurrency: ReportHomeCurrencyValues }>> {
  return queryIndicatorTotals<BillingTotalsByCurrency>(
    externalDbs,
    tenantConnection,
    startDate,
    endExclusive,
    indicatorExpressions.billing,
    'totalBilling',
    sourceFields,
    valueHomeCurrencyAmount,
    lang,
    companySettings
  );
}

/** Ejecuta ventas netas por moneda, incluidos recibos de venta y notas de credito. */
export async function queryNetSalesTotals(
  externalDbs: readonly IExternalDb[],
  tenantConnection: mongoose.Connection,
  startDate: Date,
  endExclusive: Date,
  sourceFields: BillingSourceFields,
  valueHomeCurrencyAmount: HomeCurrencyAmountValuator,
  lang?: string,
  companySettings?: CompanyAdvancedSettings
): Promise<Record<string, NetSalesTotalsByCurrency & { _homeCurrency: ReportHomeCurrencyValues }>> {
  return queryIndicatorTotals<NetSalesTotalsByCurrency>(
    externalDbs,
    tenantConnection,
    startDate,
    endExclusive,
    indicatorExpressions.netSales,
    reportColumnKeys.netSales,
    sourceFields,
    valueHomeCurrencyAmount,
    lang,
    companySettings
  );
}
