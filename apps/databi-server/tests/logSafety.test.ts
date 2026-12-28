import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { omitPaginationFromReportFilters, redactUrl } from '../utils/logSafety.js';
import { requestLogging } from '../middlewares/requestLogging.js';
import { logger } from '../utils/logger.js';

test('redactUrl oculta el secreto de bypass de Vercel y conserva el resto del query', () => {
  assert.equal(
    redactUrl('/companies/1?a=1&x-vercel-protection-bypass=secreto123&b=2'),
    '/companies/1?a=1&x-vercel-protection-bypass=%5BREDACTED%5D&b=2'
  );
  assert.ok(!redactUrl('/x?x-vercel-protection-bypass=secreto123').includes('secreto123'));
});

test('redactUrl también oculta x-vercel-set-bypass-cookie', () => {
  const out = redactUrl('/x?x-vercel-set-bypass-cookie=samesitenone');
  assert.ok(!out.includes('samesitenone'));
});

test('redactUrl no toca las URL sin parámetros sensibles', () => {
  for (const url of ['/', '/auth/session', '/table-data/1/T?page=2&limit=50', '/x?a=1&b=dos']) {
    assert.equal(redactUrl(url), url);
  }
});

test('redactUrl tolera valores vacíos o indefinidos', () => {
  assert.equal(redactUrl(undefined), '');
  assert.equal(redactUrl(''), '');
  assert.equal(redactUrl('/x?'), '/x?');
});

test('redactUrl oculta el secreto aunque venga repetido', () => {
  const out = redactUrl('/x?x-vercel-protection-bypass=uno&x-vercel-protection-bypass=dos');
  assert.ok(!out.includes('uno') && !out.includes('dos'));
});

test('successful navigation requests do not emit HTTP logs, while failures remain diagnosable', context => {
  const log = context.mock.method(logger, 'log', () => {});
  const finish = (statusCode: number) => {
    const response = new EventEmitter() as EventEmitter & { locals: Record<string, unknown>; statusCode: number; setHeader: () => void };
    response.locals = {};
    response.statusCode = statusCode;
    response.setHeader = () => {};
    requestLogging(
      { method: 'GET', baseUrl: '/logs', route: { path: '/' } } as Request,
      response as unknown as Response,
      () => {}
    );
    response.emit('finish');
  };

  finish(200);
  assert.equal(log.mock.callCount(), 0);
  finish(500);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(log.mock.calls[0].arguments[0].level, 'error');
});

test('omitPaginationFromReportFilters removes page and pageSize without mutating or dropping real filters', () => {
  const input = { currency: 'CRC', search: 'acme', page: 10, pageSize: 50 };
  const cleaned = omitPaginationFromReportFilters(input);
  assert.deepEqual(cleaned, { currency: 'CRC', search: 'acme' });
  assert.equal(input.page, 10);
  assert.equal(input.pageSize, 50);
  assert.deepEqual(omitPaginationFromReportFilters({ page: 2, pageSize: 25 }), {});
});