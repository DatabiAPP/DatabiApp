import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test, { after } from 'node:test';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';

// Los límites se leen al cargar el módulo: se fijan valores pequeños antes de importarlo.
process.env.SESSION_SECRET = 'secreto-de-prueba-'.padEnd(48, 'x');
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.RATE_LIMIT_ANON_PER_MIN = '3';
process.env.RATE_LIMIT_USER_PER_MIN = '5';
delete process.env.RATE_LIMIT_DISABLED;

const express = (await import('express')).default;
const cookieParser = (await import('cookie-parser')).default;
const { globalLimiter, loginAccountKey, normalizeLoginEmail } = await import(
  '../middlewares/rateLimiters.js'
);
const { signSession } = await import('../utils/sessionToken.js');
const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');

const app = express();
app.set('trust proxy', 1);
app.use(cookieParser());
app.use(globalLimiter);
app.get('/ping', (_req, res) => res.json({ ok: true }));
app.get('/external-dbs/cron/full-sync', (_req, res) => res.json({ ok: true }));
const server = app.listen(0);
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

const sessionFor = (id: string): AuthSession =>
  ({
    user: { id, email: `${id}@x.com`, name: id, companyIds: [], roles: ['admin'], provider: 'local' },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    provider: 'local',
  }) as AuthSession;

async function hit(ip: string, userId?: string, path = '/ping') {
  const headers: Record<string, string> = { 'X-Forwarded-For': ip };
  if (userId) headers.Cookie = `${SESSION_COOKIE_NAME}=${signSession(sessionFor(userId))}`;
  return fetch(base + path, { headers });
}

async function burst(count: number, ip: string, userId?: string, path?: string) {
  const statuses: number[] = [];
  for (let i = 0; i < count; i++) statuses.push((await hit(ip, userId, path)).status);
  return statuses;
}

test('anónimo: tras el límite responde 429 con el formato de error de la API', async () => {
  assert.deepEqual(await burst(3, '10.0.0.1'), [200, 200, 200]);
  const blocked = await hit('10.0.0.1');
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0, 'debe incluir Retry-After');
  const body = (await blocked.json()) as { error: string; retryAfterSeconds: number };
  assert.match(body.error, /Demasiadas solicitudes/);
  assert.ok(body.retryAfterSeconds > 0);
});

test('cada IP anónima tiene su propio cupo', async () => {
  await burst(4, '10.0.0.2');
  assert.equal((await hit('10.0.0.2')).status, 429);
  assert.equal((await hit('10.0.0.3')).status, 200);
});

test('un usuario con sesión tiene su propio cupo, aunque su IP esté agotada', async () => {
  await burst(4, '10.0.0.4'); // agota el cupo anónimo de esa IP
  assert.equal((await hit('10.0.0.4')).status, 429);
  assert.deepEqual(await burst(5, '10.0.0.4', 'usuario-a'), [200, 200, 200, 200, 200]);
  assert.equal((await hit('10.0.0.4', 'usuario-a')).status, 429);
});

test('usuarios distintos tras la MISMA IP no se afectan entre sí', async () => {
  await burst(6, '10.0.0.5', 'usuario-b');
  assert.equal((await hit('10.0.0.5', 'usuario-b')).status, 429);
  assert.equal((await hit('10.0.0.5', 'usuario-c')).status, 200);
});

test('una cookie sin firma no da cupo de usuario: se trata como anónimo', async () => {
  const forged = encodeURIComponent(JSON.stringify(sessionFor('usuario-d')));
  const statuses: number[] = [];
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${base}/ping`, {
      headers: { 'X-Forwarded-For': '10.0.0.6', Cookie: `${SESSION_COOKIE_NAME}=${forged}` },
    });
    statuses.push(r.status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});

test('el cron de Vercel nunca se limita', async () => {
  const statuses = await burst(8, '10.0.0.7', undefined, '/external-dbs/cron/full-sync');
  assert.ok(statuses.every(status => status === 200));
});

test('RATE_LIMIT_DISABLED=true apaga los límites sin reiniciar', async () => {
  await burst(4, '10.0.0.8');
  assert.equal((await hit('10.0.0.8')).status, 429);
  process.env.RATE_LIMIT_DISABLED = 'true';
  try {
    assert.ok((await burst(6, '10.0.0.8')).every(status => status === 200));
  } finally {
    delete process.env.RATE_LIMIT_DISABLED;
  }
  assert.equal((await hit('10.0.0.8')).status, 429);
});

test('normalizeLoginEmail: recorta, pasa a minúsculas y rechaza valores no válidos', () => {
  assert.equal(normalizeLoginEmail('  Ana@Example.COM '), 'ana@example.com');
  for (const bad of [undefined, null, 42, {}, '', '   ', 'a'.repeat(255)]) {
    assert.equal(normalizeLoginEmail(bad), null, String(bad));
  }
});

test('loginAccountKey: el mismo email da la misma clave (sin importar mayúsculas/espacios)', () => {
  const key = (email: unknown, ip = '1.1.1.1') => loginAccountKey({ body: { email }, ip } as never);
  assert.equal(key('Ana@x.com'), key('  ana@X.COM '));
  assert.notEqual(key('ana@x.com'), key('otra@x.com'));
  assert.equal(key('ana@x.com', '1.1.1.1'), key('ana@x.com', '9.9.9.9'), 'no depende de la IP');
});

test('loginAccountKey: no guarda el email en claro y sin email cae a la IP', () => {
  const withEmail = loginAccountKey({ body: { email: 'ana@x.com' }, ip: '1.1.1.1' } as never);
  assert.ok(!withEmail.includes('ana@x.com'));
  assert.match(withEmail, /^email:[0-9a-f]{64}$/);
  assert.match(loginAccountKey({ body: {}, ip: '1.1.1.1' } as never), /^ip:/);
  assert.match(loginAccountKey({ body: undefined, ip: '1.1.1.1' } as never), /^ip:/);
});
