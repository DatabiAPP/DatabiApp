import assert from 'node:assert/strict';
import test from 'node:test';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { getReportCatalog, getReportStrategy } = await import('./reportRegistry.js');

test('expone el catálogo de reportes registrados', () => {
  const catalog = getReportCatalog();

  assert.deepEqual(
    catalog.map(report => report.key),
    [
      'invoices',
      'total-billing',
      'billing-payments-by-customer',
      'customer-list',
      'accounts-receivable-aging',
      'customers-without-sales',
      'item-list',
      'item-costs',
      'items-without-sales',
    ]
  );
  assert.equal(catalog[0]?.filters.length, 2);
  assert.equal(catalog[1]?.filters.length, 2);
  assert.equal(catalog[2]?.filters.length, 2);
  assert.equal(catalog[3]?.filters.length, 0);
  assert.equal(catalog[4]?.filters.length, 2);
  assert.equal(catalog[5]?.filters.length, 2);
  assert.equal(catalog[6]?.filters.length, 0);
  assert.equal(catalog[7]?.filters.length, 0);
  assert.equal(catalog[8]?.filters.length, 2);
});

test('resuelve la Strategy de invoices por su clave pública', () => {
  const strategy = getReportStrategy('invoices');

  assert.equal(strategy.definition.key, 'invoices');
  assert.deepEqual(
    strategy.validateFilters({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
    {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }
  );
});

test('rechaza una Strategy inexistente con 404', () => {
  assert.throws(
    () => getReportStrategy('missing'),
    (error: { status?: number; message?: string }) =>
      error.status === 404 && error.message === 'Reporte no encontrado'
  );
});

test('rechaza rangos de fechas inválidos', () => {
  const strategy = getReportStrategy('invoices');

  assert.throws(() =>
    strategy.validateFilters({
      startDate: '2026-02-01',
      endDate: '2026-01-31',
    })
  );
});

test('valida los filtros de facturación total', () => {
  const strategy = getReportStrategy('total-billing');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
    {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }
  );
});

test('valida los filtros de análisis de facturación y pagos por cliente', () => {
  const strategy = getReportStrategy('billing-payments-by-customer');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
    {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }
  );
});

test('mantiene abiertos los filtros del listado de clientes', () => {
  const strategy = getReportStrategy('customer-list');

  assert.deepEqual(strategy.validateFilters({ status: 'active' }), { status: 'active' });
});

test('valida los filtros de antigüedad de cuentas por cobrar', () => {
  const strategy = getReportStrategy('accounts-receivable-aging');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
    {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }
  );
});

test('valida los filtros de clientes sin ventas', () => {
  const strategy = getReportStrategy('customers-without-sales');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
    {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }
  );
});

test('mantiene abiertos los filtros del listado de artículos', () => {
  const strategy = getReportStrategy('item-list');

  assert.deepEqual(strategy.validateFilters({ category: 'inventory' }), {
    category: 'inventory',
  });
});

test('mantiene abiertos los filtros del listado de artículos y costos', () => {
  const strategy = getReportStrategy('item-costs');

  assert.deepEqual(strategy.validateFilters({ family: 'bikes' }), {
    family: 'bikes',
  });
});

test('valida los filtros de artículos sin ventas', () => {
  const strategy = getReportStrategy('items-without-sales');

  assert.deepEqual(
    strategy.validateFilters({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }),
    {
      startDate: '2026-01-01',
      endDate: '2026-01-31',
    }
  );
});
