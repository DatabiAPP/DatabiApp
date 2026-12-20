import {
  billingDocuments,
  billingSourceFields,
  type CompanyAdvancedSettings,
} from '@ikxvxn/databi-sharedtypes';
import { buildCompanyCurrencyExpressions, buildCurrencyNormalizationExpression } from '../../currency.js';
import type { LogicalRuleCompileContext } from '../../../utils/logicalRuleCompiler.js';

export const paymentTableCandidates = ['ReceivePayment', 'Payment', 'CustomerPayment'];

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
  }
) {
  // ExchangeRate convierte moneda del documento a moneda base. CRC presupone una empresa base CRC.
  // SDK Desktop: CreditMemoQuery / SalesReceiptQuery; valorar antes de agrupar, sin tasa promedio.
  // Hallazgo de integracion: notas USD sincronizadas sin tasa ni equivalente CRC; ExchangeRate
  // tampoco figuraba en los params de CreditMemo. Admitirlo aqui no actualiza conexiones existentes:
  // verificar disponibilidad en el conector, configurar el campo y resincronizar los historicos.
  // Si ninguna nota es convertible, no hay parcial recuperable; cero consolidado no implica cero notas.
  const supported = [
    'Invoice',
    'CreditMemo',
    'SalesReceipt',
    ...paymentTableCandidates,
  ].includes(tableName);
  const amount = decimal(amountExpression);
  const rate = decimal('$ExchangeRate');
  const nativeTotal = decimal('$TotalAmountInHomeCurrency');
  // Un saldo local solo equivale a ese saldo; CreditRemainingInHomeCurrency no es la nota emitida.
  const nativeAmount = nativeAmountField ? decimal(`$${nativeAmountField}`) : null;
  const foreignTotal = recoverQuickBooksAmountInput('TotalAmount');
  const baseCurrency = context?.baseCurrency ?? 'CRC';
  const supportsLegacyConversion = context
    ? {
        $and: [
          supported,
          context.baseCurrency === 'CRC' && context.sourceHomeCurrency === 'CRC',
          { $eq: [currencyExpression, 'USD'] },
          { $not: [context.currencyWasLinked ?? false] },
        ],
      }
    : { $and: [supported, { $eq: [currencyExpression, 'USD'] }] };
  return {
    value: {
      $let: {
        vars: { amount, rate, nativeTotal, nativeAmount, foreignTotal },
        in: {
          $switch: {
            branches: [
              { case: { $eq: [currencyExpression, baseCurrency] }, then: '$$amount' },
              {
                case: supportsLegacyConversion,
                then: {
                  $switch: {
                    branches: [
                      ...(nativeAmountField
                        ? [{ case: { $ne: ['$$nativeAmount', null] }, then: '$$nativeAmount' }]
                        : []),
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
          ...(context
            ? [{
                case: {
                  $and: [
                    { $ne: [currencyExpression, baseCurrency] },
                    { $not: [supportsLegacyConversion] },
                  ],
                },
                then: 2,
              }]
            : [{ case: { $not: [{ $in: [currencyExpression, ['CRC', 'USD']] }] }, then: 2 }]),
          {
            case: { $eq: [amount, null] },
            then: { $cond: [{ $eq: [{ $ifNull: [amountExpression, null] }, null] }, 1, 3] },
          },
          ...(!supported ? [{ case: { $eq: [currencyExpression, 'USD'] }, then: 2 }] : []),
          {
            case: {
              $or: [
                { $and: [{ $ne: [rate, null] }, { $lte: [rate, 0] }] },
                {
                  $and: [
                    { $ne: [{ $ifNull: ['$ExchangeRate', null] }, null] },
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
