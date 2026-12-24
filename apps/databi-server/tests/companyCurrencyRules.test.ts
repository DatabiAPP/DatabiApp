import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import * as currency from '../reports/currency.js';
import {
  buildQuickBooksHomeCurrencyFields,
  buildQuickBooksHomeCurrencyValuation,
} from '../reports/origins/quickbooksDesktop/homeCurrency.js';
import {
  buildHomeCurrencyProjection,
  buildHomeCurrencyRowProjection,
  canonicalizeReportDecimal,
} from '../reports/homeCurrency.js';

test('source currency declarations match ObjectId casing consistently with validation', () => {
  const settings = {
    dataSource: 'quickbooks_desktop' as const,
    multiCurrency: true,
    currencies: ['USD' as const],
    baseCurrency: 'USD' as const,
    currencyLinks: [],
    enabledItemTypes: [],
    sourceHomeCurrencies: [{ sourceId: 'ABCDEF0123456789ABCDEF01', currency: 'USD' as const }],
  };
  assert.equal(
    currency.getCompanyCurrencyForSource(settings, 'abcdef0123456789abcdef01')?.sourceHomeCurrency,
    'USD'
  );
});

test('currency links reinterpret amounts before applying company currency restrictions', async context => {
  assert.equal(typeof currency.buildCompanyCurrencyExpressions, 'function');
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  const connection = await mongoose.createConnection(mongo.getUri()).asPromise();
  context.after(() => connection.close());
  const collection = connection.collection('currencies');
  await collection.insertMany([
    { code: 'USD', amount: 100 },
    { code: 'EUR', amount: 200 },
    { code: 'GBP', amount: 300 },
  ]);
  const settings = {
    multiCurrency: true,
    currencies: ['CRC', 'EUR'] as const,
    baseCurrency: 'CRC' as const,
    currencyLinks: [{ from: 'USD' as const, to: 'CRC' as const }],
  };
  const expressions = currency.buildCompanyCurrencyExpressions('$code', settings);
  const rows = await collection.aggregate([
    { $project: { _id: 0, amount: 1, currency: expressions.currency, allowed: expressions.allowed } },
    { $sort: { amount: 1 } },
  ]).toArray();
  assert.deepEqual(rows.map(({ amount, currency: code, allowed }) => ({ amount, code, allowed })), [
    { amount: 100, code: 'CRC', allowed: true },
    { amount: 200, code: 'EUR', allowed: true },
    { amount: 300, code: 'Moneda no encontrada', allowed: false },
  ]);

  const singleCurrency = currency.buildCompanyCurrencyExpressions('$code', {
    ...settings,
    multiCurrency: false,
  });

  const result = await collection.aggregate([
    { $project: { _id: 0, amount: 1, allowed: singleCurrency.allowed } },
    { $match: { allowed: true } },
  ]).toArray();
  assert.deepEqual(result, [{ amount: 100, allowed: true }]);
});

test('verifiable conversions work for CRC, USD and EUR bases while mismatches remain unsupported', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  const connection = await mongoose.createConnection(mongo.getUri()).asPromise();
  context.after(() => connection.close());
  const collection = connection.collection('valuation');
  await collection.insertMany([
    { code: 'USD', amount: 10, ExchangeRate: 500 },
    { code: 'CRC', amount: 5000, ExchangeRate: 0.002 },
    { code: 'USD_EUR', codeValue: 'USD', amount: 100, ExchangeRate: 0.92 },
  ]);
  const usdValuation = buildQuickBooksHomeCurrencyValuation(
    'Invoice',
    '$amount',
    '$code',
    undefined,
    { baseCurrency: 'USD', sourceHomeCurrency: 'USD' }
  );
  const usdRows = await collection.aggregate([
    { $match: { code: { $in: ['USD', 'CRC'] } } },
    { $project: { _id: 0, code: 1, value: usdValuation.value, failure: usdValuation.failureReason } },
    { $sort: { code: -1 } },
  ]).toArray();
  assert.equal(canonicalizeReportDecimal(String(usdRows[0].value)), '10');
  assert.equal(canonicalizeReportDecimal(String(usdRows[1].value)), '10');

  const eurValuation = buildQuickBooksHomeCurrencyValuation(
    'Invoice',
    '$amount',
    '$codeValue',
    undefined,
    { baseCurrency: 'EUR', sourceHomeCurrency: 'EUR' }
  );
  const [eurRow] = await collection.aggregate([
    { $match: { code: 'USD_EUR' } },
    { $project: { _id: 0, value: eurValuation.value } },
  ]).toArray();
  assert.equal(canonicalizeReportDecimal(String(eurRow.value)), '92');

  for (const [matchCode, valuationContext] of [
    ['CRC', { baseCurrency: 'USD' as const, sourceHomeCurrency: 'CRC' as const }],
    ['USD', { baseCurrency: 'CRC' as const, sourceHomeCurrency: 'USD' as const }],
    ['USD', { baseCurrency: 'CRC' as const, sourceHomeCurrency: 'CRC' as const, currencyWasLinked: true }],
  ] as const) {
    const unsafe = buildQuickBooksHomeCurrencyValuation(
      'Invoice', '$amount', '$code', undefined, valuationContext
    );
    const [row] = await collection.aggregate([
      { $match: { code: matchCode } },
      { $project: { _id: 0, value: unsafe.value, failure: unsafe.failureReason } },
    ]).toArray();
    assert.equal(row.value, null);
    assert.equal(row.failure, 2);
  }
});

test('report monetary metadata identifies the configured base', () => {
  assert.equal(buildHomeCurrencyProjection(['total'], 'USD').currency, 'USD');
  assert.equal(buildHomeCurrencyRowProjection(['total'], 'EUR').currency, 'EUR');
});

test('report currency fields carry company restrictions into document valuation', async context => {
  const mongo = await MongoMemoryServer.create();
  context.after(() => mongo.stop());
  const connection = await mongoose.createConnection(mongo.getUri()).asPromise();
  context.after(() => connection.close());
  const collection = connection.collection('report_currency');
  await collection.insertMany([
    { code: 'USD', amount: 10, ExchangeRate: 500 },
    { code: 'EUR', amount: 10, ExchangeRate: 500 },
  ]);
  const fields = buildQuickBooksHomeCurrencyFields(
    'Invoice',
    { total: '$amount' },
    undefined,
    '$code',
    {},
    {
      settings: {
        multiCurrency: true,
        currencies: ['USD'],
        baseCurrency: 'USD',
        currencyLinks: [],
      },
      sourceHomeCurrency: 'USD',
    }
  );
  const rows = await collection.aggregate([
    ...fields.map(field => ({ $addFields: field })),
    { $project: { _id: 0, code: 1, allowed: '$_reportCurrencyAllowed', value: '$_home_total' } },
    { $sort: { code: -1 } },
  ]).toArray();
  assert.equal(rows[0].allowed, true);
  assert.equal(String(rows[0].value), '10');
  assert.equal(rows[1].allowed, false);
});
