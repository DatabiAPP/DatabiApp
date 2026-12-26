import assert from 'node:assert/strict';
import test from 'node:test';
import { companySchemas } from '../schemas/company.js';

const settings = {
  dataSource: 'quickbooks_desktop',
  multiCurrency: true,
  currencies: ['CRC', 'USD'],
  baseCurrency: 'CRC',
  currencyLinks: [{ from: 'USD', to: 'CRC' }],
  consolidatedCustomer: true,
  enabledItemTypes: ['inventory', 'service'],
};

function validate(body: unknown) {
  return companySchemas.advancedSettings?.body.safeParse(body);
}

test('accepts a directed currency reinterpretation and enabled item types', () => {
  assert.equal(validate(settings)?.success, true);
});

test('rejects a base currency that is not configured', () => {
  assert.equal(validate({ ...settings, baseCurrency: 'EUR' })?.success, false);
});

test('rejects duplicate and self-referencing currency links', () => {
  assert.equal(validate({
    ...settings,
    currencyLinks: [{ from: 'USD', to: 'CRC' }, { from: 'USD', to: 'EUR' }],
  })?.success, false);
  assert.equal(validate({
    ...settings,
    currencyLinks: [{ from: 'USD', to: 'USD' }],
  })?.success, false);
});

test('rejects links originating from base currency or targeting non-base in monocurrency', () => {
  assert.equal(validate({
    ...settings,
    baseCurrency: 'CRC',
    currencyLinks: [{ from: 'CRC', to: 'USD' }],
  })?.success, false);
  assert.equal(validate({
    ...settings,
    multiCurrency: false,
    baseCurrency: 'CRC',
    currencies: ['CRC', 'USD'],
    currencyLinks: [{ from: 'EUR', to: 'USD' }],
  })?.success, false);
});

test('accepts legacy settings without an explicit consolidation preference', () => {
  const { consolidatedCustomer: _omitted, ...legacy } = settings;
  const result = validate(legacy);
  assert.equal(result?.success, true);
  if (result?.success) assert.equal(result.data.consolidatedCustomer, undefined);
});

test('accepts an explicit consolidation preference and mismatch confirmation', () => {
  const result = validate({ ...settings, confirmMismatches: true });
  assert.equal(result?.success && result.data.confirmMismatches, true);
  const disabled = validate({ ...settings, consolidatedCustomer: false });
  assert.equal(disabled?.success && disabled.data.consolidatedCustomer, false);
});

test('rejects duplicate item types and source ids independent of hex case', () => {
  const id = 'abcdefabcdefabcdefabcdef';
  assert.equal(validate({ ...settings, enabledItemTypes: ['service', 'service'] })?.success, false);
  assert.equal(validate({
    ...settings,
    sourceHomeCurrencies: [{ sourceId: id, currency: 'CRC' }, { sourceId: id.toUpperCase(), currency: 'USD' }],
  })?.success, false);
});
