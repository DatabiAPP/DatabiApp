const assert = require('node:assert/strict');
const { test } = require('node:test');
const { NextRequest } = require('next/server');
const { unstable_doesMiddlewareMatch } = require('next/experimental/testing/server');

require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node' },
});

const { config, middleware } = require('../src/middleware');

test('Azure health check bypasses middleware without exposing other routes', () => {
  const matches = url => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

  assert.equal(matches('/.swa/health.html'), false);
  assert.equal(matches('/.swa/health.html/other'), true);
  assert.equal(matches('/.swa/private'), true);
  assert.equal(matches('/inicio'), true);
  assert.equal(matches('/login'), true);
  assert.equal(matches('/_next/static/test.js'), false);

  const response = middleware(new NextRequest('https://example.com/inicio'));
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get('location')).pathname, '/login');
});
