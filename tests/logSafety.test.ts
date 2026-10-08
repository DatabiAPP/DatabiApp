import assert from 'node:assert/strict';
import test from 'node:test';
import { redactUrl } from '../utils/logSafety.js';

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
