import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getUtcDayRangeForTimeZone,
  getUtcDayRangeFromDisplayDate,
} from '../utils/dateUtils.js';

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

test('getUtcDayRangeForTimeZone convierte el día local en un rango UTC', () => {
  const range = getUtcDayRangeForTimeZone('2026-03-08', 'America/Los_Angeles');

  assert.equal(range?.start.toISOString(), '2026-03-08T08:00:00.000Z');
  assert.equal(range?.end.toISOString(), '2026-03-09T07:00:00.000Z');
});

test('getUtcDayRangeForTimeZone admite días de 25 horas', () => {
  const range = getUtcDayRangeForTimeZone('2026-11-01', 'America/Los_Angeles');

  assert.equal(range?.start.toISOString(), '2026-11-01T07:00:00.000Z');
  assert.equal(range?.end.toISOString(), '2026-11-02T08:00:00.000Z');
});

test('getUtcDayRangeForTimeZone inicia en la primera hora válida tras un salto de medianoche', () => {
  const range = getUtcDayRangeForTimeZone('2018-11-04', 'America/Sao_Paulo');

  assert.equal(range?.start.toISOString(), '2018-11-04T03:00:00.000Z');
  assert.equal(range?.end.toISOString(), '2018-11-05T02:00:00.000Z');
});

test('getUtcDayRangeForTimeZone rechaza fechas y zonas inválidas', () => {
  assert.equal(getUtcDayRangeForTimeZone('2026-02-29', 'America/Costa_Rica'), null);
  assert.equal(getUtcDayRangeForTimeZone('2026-11-28', 'Not/A_Time_Zone'), null);
});
