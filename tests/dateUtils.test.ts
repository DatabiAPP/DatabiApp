import assert from 'node:assert/strict';
import test from 'node:test';
import { getUtcDayRangeFromDisplayDate } from '../utils/dateUtils.js';

test('getUtcDayRangeFromDisplayDate construye el rango UTC del día', () => {
  const range = getUtcDayRangeFromDisplayDate('31/12/2025');

  assert.equal(range?.start.toISOString(), '2025-12-31T00:00:00.000Z');
  assert.equal(range?.end.toISOString(), '2026-01-01T00:00:00.000Z');
});

test('getUtcDayRangeFromDisplayDate acepta fechas bisiestas válidas', () => {
  const range = getUtcDayRangeFromDisplayDate('29/02/2024');

  assert.equal(range?.start.toISOString(), '2024-02-29T00:00:00.000Z');
  assert.equal(range?.end.toISOString(), '2024-03-01T00:00:00.000Z');
});

test('getUtcDayRangeFromDisplayDate rechaza fechas y formatos inválidos', () => {
  assert.equal(getUtcDayRangeFromDisplayDate('31/02/2025'), null);
  assert.equal(getUtcDayRangeFromDisplayDate('2025-12-31'), null);
  assert.equal(getUtcDayRangeFromDisplayDate('1/12/2025'), null);
});
