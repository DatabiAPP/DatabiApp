import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  CUSTOMER_CONTACT_EMAIL_PARAM,
  defaultTablesByExternalDb,
  getGeneralInfoSchema,
  getTableAliasEntry,
  hasEmailFormat,
  requiresEmailFormat,
  TypeOfOriginEnum,
} = require('../dist/index.js');

test('accepts common addresses and rejects incomplete or padded values', () => {
  for (const value of ['ana@example.com', 'a.b+reportes@sub.example.co.cr']) {
    assert.equal(hasEmailFormat(value), true, value);
  }
  for (const value of ['', 'ana', 'ana@', 'ana@example', '@example.com', 'ana @example.com', ' ana@example.com', 'ana@example..com']) {
    assert.equal(hasEmailFormat(value), false, JSON.stringify(value));
  }
});

test('only the Customer contact email requires the email format', () => {
  assert.equal(requiresEmailFormat('Customer', CUSTOMER_CONTACT_EMAIL_PARAM), true);
  assert.equal(requiresEmailFormat('customer', 'ContactEmail'), true);
  assert.equal(requiresEmailFormat('Customer', 'personalEmail'), false);
  assert.equal(requiresEmailFormat('Customer', 'Email'), false);
  assert.equal(requiresEmailFormat('Items', CUSTOMER_CONTACT_EMAIL_PARAM), false);
});

test('Customer exposes the contact email next to the billing email', () => {
  const origin = TypeOfOriginEnum.quickbooks_desktop;
  const customer = defaultTablesByExternalDb[origin].find(table => table.table === 'Customer');
  assert.deepEqual(
    customer.defaultParams.find(param => param.name === CUSTOMER_CONTACT_EMAIL_PARAM),
    { name: CUSTOMER_CONTACT_EMAIL_PARAM, parameterType: 'text', populationMethod: 'excel' }
  );
  assert.equal(getTableAliasEntry(origin, 'Customer').paramAliases.contactEmail, 'Correo Electrónico');
  const items = getGeneralInfoSchema(origin, 'Customer');
  const emailIndex = items.findIndex(item => item.kind === 'field' && item.key === 'Email');
  assert.deepEqual(items[emailIndex + 1], { kind: 'param', name: CUSTOMER_CONTACT_EMAIL_PARAM });
});
