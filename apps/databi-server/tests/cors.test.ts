import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFICIAL_ORIGIN,
  buildAllowedOrigins,
  createCorsOptions,
  evaluateCsrf,
  isOriginAllowed,
  normalizeOrigin,
} from '../utils/corsConfig.js';
import { generateOAuthState, isValidOAuthState } from '../utils/oauthState.js';

const PROD = { NODE_ENV: 'production' };
const DEV = { NODE_ENV: 'development' };

test('normalizeOrigin acepta solo orígenes http(s) y descarta comodines o basura', () => {
  assert.equal(normalizeOrigin('https://app.example.com/ruta?x=1'), 'https://app.example.com');
  assert.equal(normalizeOrigin('  https://app.example.com/  '), 'https://app.example.com');
  assert.equal(normalizeOrigin('*'), null);
  assert.equal(normalizeOrigin('null'), null);
  assert.equal(normalizeOrigin('javascript:alert(1)'), null);
  assert.equal(normalizeOrigin(''), null);
  assert.equal(normalizeOrigin(undefined), null);
});

test('producción: solo el dominio oficial y los configurados por https; sin localhost', () => {
  const allowed = buildAllowedOrigins({
    ...PROD,
    FRONTEND_BASE_URL: 'https://cliente.example.com/',
    CORS_ALLOWED_ORIGINS: 'https://otro.example.com, http://inseguro.example.com, *, http://localhost:3000',
  });
  assert.deepEqual(allowed.sort(), [
    OFFICIAL_ORIGIN,
    'https://cliente.example.com',
    'https://otro.example.com',
  ].sort());
  assert.equal(isOriginAllowed('http://localhost:3000', allowed, PROD), false);
  assert.equal(isOriginAllowed('http://localhost:8080', allowed, PROD), false);
});

test('desarrollo: se permite localhost en cualquier puerto', () => {
  const allowed = buildAllowedOrigins(DEV);
  assert.equal(isOriginAllowed('http://localhost:3000', allowed, DEV), true);
  assert.equal(isOriginAllowed('http://localhost:3100', allowed, DEV), true);
  assert.equal(isOriginAllowed('http://localhost.evil.com:3000', allowed, DEV), false);
  assert.equal(isOriginAllowed('https://localhost:3000', allowed, DEV), false);
});

test('un origen ajeno o "null" nunca se permite', () => {
  const allowed = buildAllowedOrigins(PROD);
  for (const origin of ['https://evil.example', 'null', `${OFFICIAL_ORIGIN}.evil.com`, 'http://databi-client-gamma.vercel.app']) {
    assert.equal(isOriginAllowed(origin, allowed, PROD), false, origin);
  }
  assert.equal(isOriginAllowed(OFFICIAL_ORIGIN, allowed, PROD), true);
});

test('CORS rechaza con un error 403 (no 500) y permite peticiones sin Origin', () => {
  const { origin } = createCorsOptions(PROD);
  let rejected: (Error & { status?: number }) | null = null;
  origin('https://evil.example', err => { rejected = err; });
  assert.equal(rejected?.status, 403);

  let allowedWithoutOrigin: boolean | undefined;
  origin(undefined, (_err, allow) => { allowedWithoutOrigin = allow; });
  assert.equal(allowedWithoutOrigin, true);

  let allowedOfficial: boolean | undefined;
  origin(OFFICIAL_ORIGIN, (_err, allow) => { allowedOfficial = allow; });
  assert.equal(allowedOfficial, true);
});

test('CORS cachea el preflight y mantiene credenciales', () => {
  const options = createCorsOptions(PROD);
  assert.equal(options.maxAge, 600);
  assert.equal(options.credentials, true);
});

const allowed = buildAllowedOrigins(PROD);

test('CSRF: los métodos seguros siempre pasan', () => {
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    assert.equal(evaluateCsrf({ method, origin: 'https://evil.example' }, allowed, PROD), 'allow');
  }
});

test('CSRF: un método que cambia estado desde un origen ajeno se bloquea', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    assert.equal(evaluateCsrf({ method, origin: 'https://evil.example' }, allowed, PROD), 'block', method);
    assert.equal(evaluateCsrf({ method, origin: 'null' }, allowed, PROD), 'block', method);
    assert.equal(evaluateCsrf({ method, origin: OFFICIAL_ORIGIN }, allowed, PROD), 'allow', method);
  }
});

test('CSRF: sin Origin se usa Referer y luego Sec-Fetch-Site', () => {
  assert.equal(evaluateCsrf({ method: 'POST', referer: 'https://evil.example/pagina' }, allowed, PROD), 'block');
  assert.equal(evaluateCsrf({ method: 'POST', referer: `${OFFICIAL_ORIGIN}/reportes` }, allowed, PROD), 'allow');
  assert.equal(evaluateCsrf({ method: 'POST', secFetchSite: 'cross-site' }, allowed, PROD), 'block');
  assert.equal(evaluateCsrf({ method: 'POST', secFetchSite: 'same-origin' }, allowed, PROD), 'allow');
});

test('CSRF: sin señales de navegador (curl, servidor a servidor) no se bloquea', () => {
  assert.equal(evaluateCsrf({ method: 'POST' }, allowed, PROD), 'allow');
});

test('OAuth state: solo valida si coincide exactamente', () => {
  const state = generateOAuthState();
  assert.match(state, /^[0-9a-f]{32}$/);
  assert.notEqual(state, generateOAuthState());
  assert.equal(isValidOAuthState(state, state), true);
  const flipped = state.slice(0, -1) + (state.endsWith('0') ? '1' : '0');
  assert.equal(isValidOAuthState(state, flipped), false);
  assert.equal(isValidOAuthState(state, 'otro'), false);
  assert.equal(isValidOAuthState(state, undefined), false);
  assert.equal(isValidOAuthState(undefined, state), false);
  assert.equal(isValidOAuthState('', ''), false);
  assert.equal(isValidOAuthState(state, ['a']), false);
});
