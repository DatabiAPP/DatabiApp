import assert from 'node:assert/strict';
import test from 'node:test';
import { buildComparisonResult } from '../reports/comparisonData.js';
import { getComparisonPeriod } from '../reports/reportComparison.js';
import { evaluateComparisonMetrics } from '../reports/comparisonMetrics.js';
import type { ServerReportDefinition } from '../reports/reportTypes.js';

const definition: ServerReportDefinition = {
  key: 'test',
  name: 'test',
  endpoint: '/reports/test/run',
  columns: [
    { key: 'customer', label: 'Customer' },
    { key: 'total', label: 'Total', type: 'number' },
  ],
  filters: [],
};

test('evalúa fórmulas compuestas de comparación', () => {
  assert.deepEqual(
    evaluateComparisonMetrics(
      [
        {
          key: 'change_total',
          currentKey: 'current_total',
          comparedKey: 'previous_total',
          formula: 'difference',
        },
        {
          key: 'changePercent_total',
          currentKey: 'current_total',
          comparedKey: 'previous_total',
          formula: 'percentageChange',
        },
      ],
      { current_total: 120, previous_total: 100 }
    ),
    { change_total: 20, changePercent_total: 20 }
  );
});

test('desplaza un rango al año anterior', () => {
  assert.deepEqual(getComparisonPeriod({ startDate: '01-01-2026', endDate: '31-03-2026' }, -1), {
    key: '2025',
    startDate: '01-01-2025',
    endDate: '31-03-2025',
  });
});

test('ajusta el 29 de febrero al último día del año no bisiesto', () => {
  assert.deepEqual(getComparisonPeriod({ startDate: '29-02-2024', endDate: '29-02-2024' }, -1), {
    key: '2023',
    startDate: '28-02-2023',
    endDate: '28-02-2023',
  });
});

test('calcula totales y variación absoluta y porcentual', () => {
  const result = buildComparisonResult(
    [
      { customer: 'A', total: 120 },
      { customer: 'B', total: 50 },
    ],
    [
      { customer: 'A', total: 100 },
      { customer: 'C', total: 40 },
    ],
    definition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.deepEqual(result?.data, [
    {
      comparisonLabel: 'Total general',
      current_total: 170,
      previous_total: 140,
      change_total: 30,
      changePercent_total: (30 / 140) * 100,
      comparisonType: 'total',
    },
    {
      comparisonLabel: 'A',
      filterValues: { customer: 'A', total: 120 },
      current_total: 120,
      previous_total: 100,
      change_total: 20,
      changePercent_total: 20,
      comparisonType: 'row',
    },
    {
      comparisonLabel: 'B',
      filterValues: { customer: 'B', total: 50 },
      current_total: 50,
      previous_total: 0,
      change_total: 50,
      changePercent_total: null,
      comparisonType: 'row',
    },
    {
      comparisonLabel: 'C',
      filterValues: { customer: 'C', total: 40 },
      current_total: 0,
      previous_total: 40,
      change_total: -40,
      changePercent_total: -100,
      comparisonType: 'row',
    },
  ]);
});

test('suma varias filas del mismo grupo antes de comparar', () => {
  const result = buildComparisonResult(
    [
      { customer: 'A', total: 70 },
      { customer: 'A', total: 50 },
    ],
    [{ customer: 'A', total: 100 }],
    definition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.equal(result?.data[0]?.current_total, 120);
  assert.equal(result?.data[0]?.change_total, 20);
});

test('compara cada moneda en una fila independiente', () => {
  const currencyDefinition: ServerReportDefinition = {
    ...definition,
    columns: [
      { key: 'customer', label: 'Customer' },
      { key: 'currency', label: 'Currency' },
      { key: 'total', label: 'Total', type: 'number' },
    ],
  };
  const result = buildComparisonResult(
    [
      { customer: 'A', currency: 'CRC', total: 120 },
      { customer: 'A', currency: 'USD', total: 50 },
    ],
    [
      { customer: 'A', currency: 'CRC', total: 100 },
      { customer: 'A', currency: 'USD', total: 40 },
    ],
    currencyDefinition,
    'Total general',
    {
      current: { key: '2026', startDate: '01-01-2026', endDate: '31-01-2026' },
      previous: { key: '2025', startDate: '01-01-2025', endDate: '31-01-2025' },
    }
  );

  assert.deepEqual(result?.data, [
    {
      comparisonLabel: 'Total general',
      currency: 'CRC',
      current_total: 120,
      previous_total: 100,
      change_total: 20,
      changePercent_total: 20,
      comparisonType: 'total',
    },
    {
      comparisonLabel: 'Total general',
      currency: 'USD',
      current_total: 50,
      previous_total: 40,
      change_total: 10,
      changePercent_total: 25,
      comparisonType: 'total',
    },
    {
      comparisonLabel: 'A',
      currency: 'CRC',
      filterValues: { customer: 'A', currency: 'CRC', total: 120 },
      current_total: 120,
      previous_total: 100,
      change_total: 20,
      changePercent_total: 20,
      comparisonType: 'row',
    },
    {
      comparisonLabel: 'A',
      currency: 'USD',
      filterValues: { customer: 'A', currency: 'USD', total: 50 },
      current_total: 50,
      previous_total: 40,
      change_total: 10,
      changePercent_total: 25,
      comparisonType: 'row',
    },
  ]);
});
