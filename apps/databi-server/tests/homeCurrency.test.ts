import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import {
  buildQuickBooksHomeCurrencyValuation,
  buildQuickBooksHomeCurrencyFields,
  recoverQuickBooksAmountInput,
  quickBooksAmountCompilation,
} from '../reports/origins/quickbooksDesktop/homeCurrency.js';
import {
  buildHomeCurrencyGroupFields,
  buildHomeCurrencyProjection,
  canonicalizeReportDecimal,
  getCompleteHomeCurrencyAmount,
  normalizeReportHomeCurrencyValues,
} from '../reports/homeCurrency.js';
import { compileCalculatedField } from '../utils/logicalRuleCompiler.js';
import { billingDocuments } from '@ikxvxn/databi-sharedtypes';

test('canonicaliza decimales Mongo sin aceptar NaN, infinitos ni escalas fuera del contrato', () => {
  for (const [input, expected] of [
    ['1.234E+3', '1234'],
    ['-1.20E-3', '-0.0012'],
    ['0E-20', '0'],
    ['NaN', null],
    ['Infinity', null],
    ['1e-31', null],
    ['12x', null],
  ]) {
    assert.equal(canonicalizeReportDecimal(input), expected);
  }
  assert.deepEqual(
    normalizeReportHomeCurrencyValues({
      currency: 'CRC',
      values: { total: '1.23E+3', tax: 'NaN' },
    }),
    {
      currency: 'CRC',
      values: { total: '1230', tax: null },
      reasons: { tax: 'invalid-data' },
    }
  );
});

test('solo devuelve importes base completos y numéricos', () => {
  const metadata = {
    currency: 'CRC',
    values: {
      totalBilling: '123.45',
      netSales: '0',
      partial: '20',
      missing: null,
      invalid: 'not-a-number',
    },
    reasons: { partial: 'missing-data' as const },
  };

  assert.equal(getCompleteHomeCurrencyAmount(metadata, 'totalBilling'), 123.45);
  assert.equal(getCompleteHomeCurrencyAmount(metadata, 'netSales'), 0);
  assert.equal(getCompleteHomeCurrencyAmount(metadata, 'partial'), null);
  assert.equal(getCompleteHomeCurrencyAmount(metadata, 'missing'), null);
  assert.equal(getCompleteHomeCurrencyAmount(metadata, 'invalid'), null);
});

test('QuickBooks recupera por documento y conserva parciales sin ceros artificiales', async context => {
  const server = await MongoMemoryServer.create();
  context.after(() => server.stop());
  const connection = await mongoose.createConnection(server.getUri()).asPromise();
  context.after(() => connection.close());
  const collection = connection.collection('documents');
  await collection.insertMany([
    {
      name: 'native',
      CurrencyName: 'USD',
      TotalAmount: 10,
      TotalAmountInHomeCurrency: 5250,
      ExchangeRate: 500,
    },
    {
      name: 'nativeWithoutRate',
      CurrencyName: 'USD',
      Subtotal: 8,
      SalesTaxTotal: 2,
      TotalAmountInHomeCurrency: 5250,
    },
    {
      name: 'recoverSubtotal',
      CurrencyName: 'USD',
      Subtotal: 'bad',
      TotalAmount: 10,
      SalesTaxTotal: 2,
      ExchangeRate: 500,
    },
    { name: 'recoverTax', CurrencyName: 'CRC', TotalAmount: 10, Subtotal: 8 },
    { name: 'zero', CurrencyName: 'USD', TotalAmount: 0, ExchangeRate: 0 },
    {
      name: 'balance',
      CurrencyName: 'USD',
      TotalAmount: 10,
      BalanceRemaining: 10,
      TotalAmountInHomeCurrency: 5250,
      BalanceRemainingInHomeCurrency: 5100,
      ExchangeRate: 500,
    },
    { name: 'payment', CurrencyName: 'USD', TotalAmount: 10, ExchangeRate: 490 },
    { name: 'unknown', CurrencyName: 'USD', TotalAmount: 3, ExchangeRate: 0 },
    { name: 'nan', CurrencyName: 'CRC', TotalAmount: 'NaN' },
    { name: 'customer', CurrencyName: 'CRC', Balance: 12 },
    { name: 'totalOnly', CurrencyName: 'USD', TotalAmount: 10, ExchangeRate: 500 },
  ]);
  async function valued(name: string, field: string, table = 'CreditMemo', nativeField?: string) {
    const valuation = buildQuickBooksHomeCurrencyValuation(
      table,
      recoverQuickBooksAmountInput(field),
      '$CurrencyName',
      nativeField
    );
    const [row] = await collection
      .aggregate([
        { $match: { name } },
        {
          $project: {
            _id: 0,
            value: {
              $convert: { input: valuation.value, to: 'string', onNull: null, onError: null },
            },
          },
        },
      ])
      .toArray();
    return row.value;
  }
  assert.equal(await valued('native', 'TotalAmount'), '5250');
  assert.equal(await valued('nativeWithoutRate', 'TotalAmount'), '5250');
  for (const table of ['CreditMemo', 'SalesReceipt']) {
    assert.equal(await valued('nativeWithoutRate', 'TotalAmount', table), '5250');
    assert.equal(await valued('nativeWithoutRate', 'Subtotal', table), null);
    assert.equal(await valued('nativeWithoutRate', 'SalesTaxTotal', table), null);
    assert.equal(await valued('recoverSubtotal', 'Subtotal', table), '4000');
  }
  assert.equal(await valued('recoverSubtotal', 'Subtotal'), '4000');
  assert.equal(await valued('recoverTax', 'SalesTaxTotal'), '2');
  assert.equal(await valued('zero', 'TotalAmount'), '0');
  assert.equal(
    await valued('balance', 'BalanceRemaining', 'Invoice', 'BalanceRemainingInHomeCurrency'),
    '5100'
  );
  assert.equal(
    await valued('native', 'TotalAmount', 'Invoice', 'BalanceRemainingInHomeCurrency'),
    '5000'
  );
  assert.equal(await valued('payment', 'TotalAmount', 'ReceivePayment'), '4900');
  assert.equal(await valued('unknown', 'TotalAmount'), null);
  assert.equal(await valued('nan', 'TotalAmount'), null);
  assert.equal(await valued('customer', 'Balance', 'Customer'), '12');
  const custom = compileCalculatedField('custom', new Map([['custom', 'TotalAmount * 2']]), {
    databaseId: 'test',
    tableName: 'CreditMemo',
    ...quickBooksAmountCompilation,
  });
  const customValue = buildQuickBooksHomeCurrencyValuation('CreditMemo', custom, '$CurrencyName');
  const [customRow] = await collection
    .aggregate([
      { $match: { name: 'native' } },
      { $project: { value: { $toString: customValue.value } } },
    ])
    .toArray();
  assert.equal(customRow.value, '10000');
  for (const document of Object.values(billingDocuments)) {
    const compile = (rules: Map<string, string>) =>
      compileCalculatedField(document.amountField, rules, {
        databaseId: 'test',
        tableName: document.tableName,
        ...quickBooksAmountCompilation,
      });
    const defaultRules = new Map([[document.amountField, document.expression]]);
    const amount = compile(defaultRules);
    const valuation = buildQuickBooksHomeCurrencyValuation(
      document.tableName,
      amount,
      '$CurrencyName'
    );
    const [recovered] = await collection
      .aggregate([
        { $match: { name: 'totalOnly' } },
        { $project: { amount: { $toString: amount }, home: { $toString: valuation.value } } },
      ])
      .toArray();
    assert.equal(recovered.amount, '10');
    assert.equal(recovered.home, '5000');
    for (const rules of [
      new Map([[document.amountField, 'Subtotal * 2']]),
      new Map([...defaultRules, ['Subtotal', 'SalesTaxTotal * 2']]),
    ]) {
      const [customMissing] = await collection
        .aggregate([
          { $match: { name: 'totalOnly' } },
          { $project: { amount: { $toString: compile(rules) } } },
        ])
        .toArray();
      assert.equal(
        customMissing.amount,
        document.expression === 'TotalAmount' &&
          rules.get(document.amountField) === document.expression
          ? '10'
          : null
      );
    }
  }
  async function summed(names: string[]) {
    const [row] = await collection
      .aggregate([
        { $match: { name: { $in: names } } },
        ...buildQuickBooksHomeCurrencyFields('CreditMemo', {
          total: recoverQuickBooksAmountInput('TotalAmount'),
        }).map(fields => ({ $addFields: fields })),
        { $group: { _id: null, ...buildHomeCurrencyGroupFields(['total']) } },
        { $project: { _id: 0, home: buildHomeCurrencyProjection(['total']) } },
      ])
      .toArray();
    return normalizeReportHomeCurrencyValues(row.home);
  }
  assert.deepEqual(await summed(['native', 'unknown']), {
    currency: 'CRC',
    values: { total: '5250' },
    reasons: { total: 'invalid-data' },
  });
  assert.deepEqual(await summed(['unknown', 'nan']), {
    currency: 'CRC',
    values: { total: null },
    reasons: { total: 'invalid-data' },
  });
});
