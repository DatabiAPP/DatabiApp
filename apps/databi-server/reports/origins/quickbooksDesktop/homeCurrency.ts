import {
  AMOUNT_IN_BASE_CURRENCY_FIELD,
  billingDocuments,
  billingSourceFields,
  currencyDefinitions,
  type CompanyAdvancedSettings,
  type LogicalRuleExpression,
} from '@ikxvxn/databi-sharedtypes';
import { buildCompanyCurrencyExpressions, buildCurrencyNormalizationExpression } from '../../currency.js';
import {
  compileCalculatedField,
  type LogicalRuleCompileContext,
} from '../../../utils/logicalRuleCompiler.js';
import DynamicModelRegistry from '../../../utils/dynamicModelRegistry.js';
import type {
  TableBaseCurrencySpec,
  TableBaseCurrencyStrategy,
} from '../../../externalDbHelpers/originStrategyHandlers.js';

export const paymentTableCandidates = ['ReceivePayment', 'Payment', 'CustomerPayment'];
const recognizedCurrencyCodes = currencyDefinitions.map(currency => currency.code);
const detailSalesTables = ['InvoiceLineItem', 'CreditMemoLineItem', 'SalesReceiptLineItem'] as const;

function decimal(input: unknown) {
  return {
    $let: {
      vars: {
        text: { $trim: { input: { $convert: { input, to: 'string', onError: '', onNull: '' } } } },
      },
      in: {
        $cond: [
          {
            $regexMatch: {
              input: '$$text',
              regex: '^[+-]?(?:[0-9]+(?:\\.[0-9]*)?|\\.[0-9]+)(?:[eE][+-]?[0-9]+)?$',
            },
          },
          { $convert: { input: '$$text', to: 'decimal', onError: null, onNull: null } },
          null,
        ],
      },
    },
  };
}

// QuickBooks: total = subtotal + impuesto; recuperar solo equivalencias del mismo documento.
export function recoverQuickBooksAmountInput(fieldName: string): unknown {
  const raw = decimal(`$${fieldName}`);
  const fields: Record<string, unknown> = {
    Subtotal: { $subtract: [decimal('$TotalAmount'), decimal('$SalesTaxTotal')] },
    SalesTaxTotal: { $subtract: [decimal('$TotalAmount'), decimal('$Subtotal')] },
    TotalAmount: { $add: [decimal('$Subtotal'), decimal('$SalesTaxTotal')] },
  };
  return Object.prototype.hasOwnProperty.call(fields, fieldName)
    ? { $ifNull: [raw, fields[fieldName]] }
    : raw;
}

export const quickBooksAmountCompilation = {
  numericType: 'decimal',
  resolveInput: recoverQuickBooksAmountInput,
  resolveCalculatedInput(fieldName, expression, fields) {
    const document = Object.values(billingDocuments).find(item => item.amountField === fieldName);
    // TotalAmount rescata la suma por defecto aun si faltan ambos componentes; nunca un override.
    const canRecoverTotal = document && fields.get(fieldName) === document.expression &&
      ![billingSourceFields.subtotal, billingSourceFields.tax, billingSourceFields.totalAmount]
        .some(field => fields.has(field));
    return canRecoverTotal ? { $ifNull: [expression, decimal('$TotalAmount')] } : expression;
  },
} satisfies Pick<LogicalRuleCompileContext,
  'numericType' | 'resolveInput' | 'resolveCalculatedInput'>;

// Facturación = Facturas − Notas de crédito
// Ventas netas = Facturas + Recibos de venta − Notas de crédito
export function buildQuickBooksHomeCurrencyValuation(
  tableName: string,
  amountExpression: unknown,
  currencyExpression: unknown,
  nativeAmountField?: string,
  context?: {
    baseCurrency: 'CRC' | 'USD' | 'EUR';
    sourceHomeCurrency?: 'CRC' | 'USD' | 'EUR';
    currencyWasLinked?: unknown;
  },
  options?: {
    rateExpression?: unknown;
    allowNativeTotal?: boolean;
  }
) {
  // ExchangeRate en QB expresa unidades de moneda local del archivo por 1 unidad extranjera.
  // Solo se autoriza convertir cuando sourceHomeCurrency === baseCurrency y la moneda no fue enlazada.
  const supported = [
    'Invoice',
    'CreditMemo',
    'SalesReceipt',
    ...detailSalesTables,
    ...paymentTableCandidates,
  ].includes(tableName);
  const amount = decimal(amountExpression);
  const rawRateInput = options?.rateExpression ?? '$ExchangeRate';
  const rate = decimal(rawRateInput);
  const allowNativeTotal = options?.allowNativeTotal ?? true;
  const nativeTotal = allowNativeTotal ? decimal('$TotalAmountInHomeCurrency') : null;
  // Un saldo local solo equivale a ese saldo; CreditRemainingInHomeCurrency no es la nota emitida.
  const nativeAmount = nativeAmountField ? decimal(`$${nativeAmountField}`) : null;
  const foreignTotal = allowNativeTotal ? recoverQuickBooksAmountInput('TotalAmount') : null;
  const baseCurrency = context?.baseCurrency ?? 'CRC';
  const isVerifiableConversion = context
    ? {
        $and: [
          supported,
          Boolean(context.sourceHomeCurrency) && context.baseCurrency === context.sourceHomeCurrency,
          { $in: [currencyExpression, recognizedCurrencyCodes] },
          { $ne: [currencyExpression, baseCurrency] },
          { $not: [context.currencyWasLinked ?? false] },
        ],
      }
    : {
        $and: [
          supported,
          { $in: [currencyExpression, recognizedCurrencyCodes] },
          { $ne: [currencyExpression, baseCurrency] },
        ],
      };
  return {
    value: {
      $let: {
        vars: { amount, rate, nativeTotal, nativeAmount, foreignTotal },
        in: {
          $switch: {
            branches: [
              { case: { $eq: [currencyExpression, baseCurrency] }, then: '$$amount' },
              {
                case: isVerifiableConversion,
                then: {
                  $switch: {
                    branches: [
                      ...(nativeAmountField
                        ? [{ case: { $ne: ['$$nativeAmount', null] }, then: '$$nativeAmount' }]
                        : []),
                      ...(allowNativeTotal
                        ? [
                            {
                              case: {
                                $and: [
                                  !nativeAmountField,
                                  { $ne: ['$$foreignTotal', null] },
                                  { $eq: ['$$amount', '$$foreignTotal'] },
                                  { $ne: ['$$nativeTotal', null] },
                                ],
                              },
                              then: '$$nativeTotal',
                            },
                          ]
                        : []),
                      // Cero conocido es convertible sin tasa; importe ausente sigue siendo null.
                      { case: { $eq: ['$$amount', 0] }, then: '$$amount' },
                      {
                        case: { $and: [{ $ne: ['$$rate', null] }, { $gt: ['$$rate', 0] }] },
                        then: { $multiply: ['$$amount', '$$rate'] },
                      },
                    ],
                    default: null,
                  },
                },
              },
            ],
            default: null,
          },
        },
      },
    },
    failureReason: {
      $switch: {
        branches: [
          {
            case: {
              $and: [
                { $ne: [currencyExpression, baseCurrency] },
                { $not: [isVerifiableConversion] },
              ],
            },
            then: 2,
          },
          {
            case: { $eq: [amount, null] },
            then: { $cond: [{ $eq: [{ $ifNull: [amountExpression, null] }, null] }, 1, 3] },
          },
          {
            case: {
              $or: [
                { $and: [{ $ne: [rate, null] }, { $lte: [rate, 0] }] },
                {
                  $and: [
                    { $ne: [{ $ifNull: [rawRateInput, null] }, null] },
                    { $eq: [rate, null] },
                  ],
                },
              ],
            },
            then: 3,
          },
        ],
        default: 1,
      },
    },
  };
}

export function buildQuickBooksHomeCurrencyFields(
  tableName: string,
  amounts: Record<string, unknown>,
  lang?: string,
  currencyInput: string | Record<string, unknown> = {
    $ifNull: [`$${billingSourceFields.currencyName}`, `$${billingSourceFields.currencyId}`],
  },
  nativeAmountFields: Record<string, string> = {},
  companyCurrency?: {
    settings: Pick<CompanyAdvancedSettings, 'multiCurrency' | 'currencies' | 'baseCurrency' | 'currencyLinks'>;
    sourceHomeCurrency?: 'CRC' | 'USD' | 'EUR';
  }
) {
  const normalized = buildCurrencyNormalizationExpression(currencyInput, lang);
  const expressions = companyCurrency
    ? buildCompanyCurrencyExpressions(currencyInput, companyCurrency.settings, lang)
    : undefined;
  return [
    expressions
      ? {
          _reportCurrency: expressions.currency,
          _reportCurrencyAllowed: expressions.allowed,
          _reportCurrencyWasLinked: { $ne: [normalized, expressions.currency] },
        }
      : { _reportCurrency: normalized },
    Object.fromEntries(
      Object.entries(amounts).flatMap(([key, amount]) => {
        const valuation = buildQuickBooksHomeCurrencyValuation(
          tableName,
          amount,
          '$_reportCurrency',
          nativeAmountFields[key],
          companyCurrency
            ? {
                baseCurrency: companyCurrency.settings.baseCurrency,
                sourceHomeCurrency: companyCurrency.sourceHomeCurrency,
                currencyWasLinked: '$_reportCurrencyWasLinked',
              }
            : undefined
        );
        return [
          [`_home_${key}`, valuation.value],
          [`_homeFailure_${key}`, valuation.failureReason],
        ];
      })
    ),
  ];
}

// Registro declarativo Etapa 1 (ventas). Etapas futuras agregan entradas aquí sin tocar tableDataService.
const quickBooksDesktopTableCurrencySpecs: ReadonlyMap<string, TableBaseCurrencySpec> = new Map([
  [
    billingDocuments.invoice.tableName,
    {
      tableName: billingDocuments.invoice.tableName,
      amountSource: {
        kind: 'calculated',
        ruleName: billingDocuments.invoice.amountField,
        fallbackExpression: billingDocuments.invoice.expression,
      },
      useNativeTotalInHomeCurrency: false,
    },
  ],
  [
    'InvoiceLineItem',
    {
      tableName: 'InvoiceLineItem',
      join: { summaryTable: 'Invoice', localField: 'InvoiceId', foreignField: 'Id' },
      amountSource: { kind: 'field', fieldName: 'Amount' },
      useNativeTotalInHomeCurrency: false,
    },
  ],
  [
    billingDocuments.creditMemo.tableName,
    {
      tableName: billingDocuments.creditMemo.tableName,
      amountSource: {
        kind: 'calculated',
        ruleName: billingDocuments.creditMemo.amountField,
        fallbackExpression: billingDocuments.creditMemo.expression,
      },
      useNativeTotalInHomeCurrency: false,
    },
  ],
  [
    'CreditMemoLineItem',
    {
      tableName: 'CreditMemoLineItem',
      join: { summaryTable: 'CreditMemo', localField: 'CreditMemoId', foreignField: 'Id' },
      amountSource: { kind: 'field', fieldName: 'Amount' },
      useNativeTotalInHomeCurrency: false,
    },
  ],
  [
    billingDocuments.salesReceipt.tableName,
    {
      tableName: billingDocuments.salesReceipt.tableName,
      amountSource: {
        kind: 'calculated',
        ruleName: billingDocuments.salesReceipt.amountField,
        fallbackExpression: billingDocuments.salesReceipt.expression,
      },
      useNativeTotalInHomeCurrency: true,
    },
  ],
  [
    'SalesReceiptLineItem',
    {
      tableName: 'SalesReceiptLineItem',
      join: { summaryTable: 'SalesReceipt', localField: 'SalesReceiptId', foreignField: 'Id' },
      amountSource: { kind: 'field', fieldName: 'Amount' },
      useNativeTotalInHomeCurrency: false,
    },
  ],
]);

export const quickBooksDesktopTableCurrencyStrategy: TableBaseCurrencyStrategy = {
  fieldName: AMOUNT_IN_BASE_CURRENCY_FIELD,

  getTableSpec(tableName) {
    return quickBooksDesktopTableCurrencySpecs.get(tableName);
  },

  buildPipelineStages({ externalDb, tableName, calculatedRules, companyCurrency, lang }) {
    const spec = quickBooksDesktopTableCurrencySpecs.get(tableName);
    if (!spec) return undefined;

    const normalizedSettings = {
      multiCurrency: companyCurrency.settings.multiCurrency ?? true,
      baseCurrency: companyCurrency.settings.baseCurrency ?? 'CRC',
      currencies: companyCurrency.settings.currencies ?? ['CRC', 'USD'],
      currencyLinks: companyCurrency.settings.currencyLinks ?? [],
    };
    const enforcesSingleCurrencyFilter =
      companyCurrency.configured && normalizedSettings.multiCurrency === false;

    const tempFields = [
      '__databiBaseCurrencyParent',
      '__databiParentCurrencyInput',
      '__databiParentExchangeRate',
      '__databiCurrency',
      '__databiCurrencyAllowed',
      '__databiCurrencyWasLinked',
    ];

    if (spec.join) {
      const hasSummaryTable = (externalDb.tables ?? []).some(
        table => table.name === spec.join!.summaryTable
      );
      if (!hasSummaryTable) {
        return {
          stages: [
            ...(enforcesSingleCurrencyFilter ? [{ $match: { _id: { $exists: false } } }] : []),
            { $set: { [AMOUNT_IN_BASE_CURRENCY_FIELD]: null } },
          ],
          requiresJoin: false,
          enforcesSingleCurrencyFilter,
        };
      }

      const summaryCollection = DynamicModelRegistry.getInstance().getCollectionName(
        spec.join.summaryTable,
        String(externalDb._id)
      );
      const currencyInput = '$__databiParentCurrencyInput';
      const normalized = buildCurrencyNormalizationExpression(currencyInput, lang);
      const expressions = buildCompanyCurrencyExpressions(currencyInput, normalizedSettings, lang);
      const amountExpression =
        spec.amountSource.kind === 'field'
          ? recoverQuickBooksAmountInput(spec.amountSource.fieldName)
          : decimal(spec.amountSource.fallbackExpression);
      const valuation = buildQuickBooksHomeCurrencyValuation(
        tableName,
        amountExpression,
        '$__databiCurrency',
        undefined,
        {
          baseCurrency: normalizedSettings.baseCurrency,
          sourceHomeCurrency: companyCurrency.sourceHomeCurrency,
          currencyWasLinked: '$__databiCurrencyWasLinked',
        },
        {
          rateExpression: '$__databiParentExchangeRate',
          allowNativeTotal: false,
        }
      );
      const parentExpr = { $arrayElemAt: ['$__databiBaseCurrencyParent', 0] };

      return {
        stages: [
          {
            $lookup: {
              from: summaryCollection,
              let: { parentId: `$${spec.join.localField}` },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $and: [
                        { $ne: ['$$parentId', null] },
                        { $ne: ['$$parentId', ''] },
                        { $eq: [`$${spec.join.foreignField}`, '$$parentId'] },
                      ],
                    },
                  },
                },
                { $project: { _id: 0, CurrencyName: 1, CurrencyId: 1, ExchangeRate: 1 } },
                { $limit: 1 },
              ],
              as: '__databiBaseCurrencyParent',
            },
          },
          {
            $addFields: {
              __databiParentCurrencyInput: {
                $let: {
                  vars: { parent: parentExpr },
                  in: { $ifNull: ['$$parent.CurrencyName', '$$parent.CurrencyId'] },
                },
              },
              __databiParentExchangeRate: {
                $let: { vars: { parent: parentExpr }, in: '$$parent.ExchangeRate' },
              },
            },
          },
          {
            $addFields: {
              __databiCurrency: expressions.currency,
              __databiCurrencyAllowed: expressions.allowed,
              __databiCurrencyWasLinked: { $ne: [normalized, expressions.currency] },
            },
          },
          ...(enforcesSingleCurrencyFilter ? [{ $match: { __databiCurrencyAllowed: true } }] : []),
          {
            $set: {
              [AMOUNT_IN_BASE_CURRENCY_FIELD]: {
                $convert: {
                  input: enforcesSingleCurrencyFilter
                    ? valuation.value
                    : { $cond: ['$__databiCurrencyAllowed', valuation.value, null] },
                  to: 'double',
                  onError: null,
                  onNull: null,
                },
              },
            },
          },
          { $unset: tempFields },
        ],
        requiresJoin: true,
        enforcesSingleCurrencyFilter,
      };
    }

    const effectiveRules = new Map<string, LogicalRuleExpression>(calculatedRules);
    const amountSource = spec.amountSource;
    const amountExpression =
      amountSource.kind === 'calculated'
        ? (() => {
            if (!effectiveRules.has(amountSource.ruleName)) {
              effectiveRules.set(amountSource.ruleName, amountSource.fallbackExpression);
            }
            return compileCalculatedField(amountSource.ruleName, effectiveRules, {
              databaseId: String(externalDb._id),
              tableName,
              ...quickBooksAmountCompilation,
            });
          })()
        : recoverQuickBooksAmountInput(amountSource.fieldName);
    const currencyInput = {
      $ifNull: [`$${billingSourceFields.currencyName}`, `$${billingSourceFields.currencyId}`],
    };
    const normalized = buildCurrencyNormalizationExpression(currencyInput, lang);
    const expressions = buildCompanyCurrencyExpressions(currencyInput, normalizedSettings, lang);
    const valuation = buildQuickBooksHomeCurrencyValuation(
      tableName,
      amountExpression,
      '$__databiCurrency',
      undefined,
      {
        baseCurrency: normalizedSettings.baseCurrency,
        sourceHomeCurrency: companyCurrency.sourceHomeCurrency,
        currencyWasLinked: '$__databiCurrencyWasLinked',
      },
      { allowNativeTotal: spec.useNativeTotalInHomeCurrency }
    );

    return {
      stages: [
        {
          $addFields: {
            __databiCurrency: expressions.currency,
            __databiCurrencyAllowed: expressions.allowed,
            __databiCurrencyWasLinked: { $ne: [normalized, expressions.currency] },
          },
        },
        ...(enforcesSingleCurrencyFilter ? [{ $match: { __databiCurrencyAllowed: true } }] : []),
        {
          $set: {
            [AMOUNT_IN_BASE_CURRENCY_FIELD]: {
              $convert: {
                input: enforcesSingleCurrencyFilter
                  ? valuation.value
                  : { $cond: ['$__databiCurrencyAllowed', valuation.value, null] },
                to: 'double',
                onError: null,
                onNull: null,
              },
            },
          },
        },
        { $unset: tempFields.slice(3) },
      ],
      requiresJoin: false,
      enforcesSingleCurrencyFilter,
    };
  },
};
