import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';

process.env.SESSION_SECRET = 'secreto-de-prueba-'.padEnd(48, 'x');
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { SESSION_TTL_MS, isSessionRevoked, sessionIssuedAtMs } = await import('../utils/sessionRevocation.js');
const { buildFrontendTokenUrl } = await import('../utils/emailVerification.js');
const { passwordChangedEmail, passwordResetEmail } = await import('../utils/emailTemplates.js');
const { signSession } = await import('../utils/sessionToken.js');
const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
const { createRequireAuth } = await import('../middlewares/requireAuth.js');

const sessionIssuedAt = (issuedAt: number) => ({ expiresAt: new Date(issuedAt + SESSION_TTL_MS).toISOString() });

test('la fecha de emisión se deriva de expiresAt', () => {
  const issued = Date.now() - 5000;
  assert.equal(sessionIssuedAtMs(sessionIssuedAt(issued)), issued);
});

test('una sesión anterior a sessionsValidAfter está revocada; una posterior no', () => {
  const now = Date.now();
  assert.equal(isSessionRevoked(sessionIssuedAt(now - 60_000), new Date(now)), true);
  assert.equal(isSessionRevoked(sessionIssuedAt(now + 1), new Date(now)), false);
});

test('sin sessionsValidAfter (cuentas que nunca restablecieron) nada se revoca', () => {
  assert.equal(isSessionRevoked(sessionIssuedAt(0), undefined), false);
  assert.equal(isSessionRevoked(sessionIssuedAt(0), null), false);
});

test('una fecha de expiración ilegible se trata como revocada (falla cerrado)', () => {
  assert.equal(isSessionRevoked({ expiresAt: 'no-es-fecha' }, new Date()), true);
});

test('el enlace de restablecimiento apunta a /auth/reset-password con el token en el fragmento', () => {
  const url = buildFrontendTokenUrl('/auth/reset-password', 'tok-_1', 'https://app.databi.cr');
  assert.equal(url, 'https://app.databi.cr/auth/reset-password#token=tok-_1');
});

test('los correos escapan el nombre y no incluyen la contraseña ni el token del aviso', () => {
  const reset = passwordResetEmail({ name: '<script>x</script>', url: 'https://a.b/auth/reset-password#token=t', ttlMinutes: 60 });
  assert.ok(!reset.html.includes('<script>'));
  assert.ok(reset.text.includes('https://a.b/auth/reset-password#token=t'));
  assert.ok(reset.html.includes('60 minutos'));
  const changed = passwordChangedEmail({ name: '<b>x</b>' });
  assert.ok(!changed.html.includes('<b>x</b>'));
  assert.ok(!/https?:\/\//.test(changed.text), 'el aviso de cambio no lleva enlaces');
});

function runRequireAuth(user: { emailVerified?: boolean; sessionsValidAfter?: Date }, issuedAt: number) {
  const session = {
    user: { id: 'u1', email: 'a@b.com', name: 'A', companyIds: ['c1'], roles: ['admin'], provider: 'local' },
    expiresAt: new Date(issuedAt + SESSION_TTL_MS).toISOString(),
    provider: 'local',
  } as AuthSession;
  const requireAuth = createRequireAuth(async () => ({ companyIds: ['c1'], roles: ['admin'], ...user }));
  const req: any = { cookies: { [SESSION_COOKIE_NAME]: signSession(session) } };
  const res: any = {
    locals: {}, statusCode: 0,
    status(code: number) { this.statusCode = code; return this; },
    json() { return this; },
  };
  let nextCalled = false;
  return requireAuth(req, res, () => { nextCalled = true; }).then(() => ({ res, nextCalled }));
}

test('requireAuth: la cookie emitida antes del restablecimiento deja de valer (401)', async () => {
  const now = Date.now();
  const { res, nextCalled } = await runRequireAuth({ sessionsValidAfter: new Date(now) }, now - 60_000);
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('requireAuth: una sesión nueva, emitida después del restablecimiento, sí pasa', async () => {
  const now = Date.now();
  assert.equal((await runRequireAuth({ sessionsValidAfter: new Date(now - 1000) }, now)).nextCalled, true);
});