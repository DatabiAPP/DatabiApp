import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';

process.env.SESSION_SECRET = 'secreto-de-prueba-'.padEnd(48, 'x');
// Algunos módulos importados transitivamente leen estas claves al cargarse.
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const { signSession, verifySessionToken } = await import('../utils/sessionToken.js');
const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
const { createRequireAuth } = await import('../middlewares/requireAuth.js');
const { companyParamGuard } = await import('../middlewares/authorize.js');
const { recommendedInProduction, validateEnv } = await import('../utils/envRules.js');

const GOOD_ENV = {
  MONGO_URI: 'x',
  ENCRYPTION_KEY: 'ab'.repeat(32),
  ENCRYPTION_IV: 'cd'.repeat(16),
  SESSION_SECRET: 's'.repeat(40),
};

function makeSession(overrides: Partial<AuthSession> = {}, companyIds: string[] = ['c1']): AuthSession {
  return {
    user: { id: 'u1', email: 'a@b.com', name: 'A', companyIds, provider: 'local' },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    provider: 'local',
    ...overrides,
  } as AuthSession;
}

function fakeRes() {
  const res: any = {
    locals: {},
    statusCode: 0,
    body: undefined,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  };
  return res;
}

const reqWith = (cookie?: unknown): any => ({ cookies: cookie === undefined ? {} : { [SESSION_COOKIE_NAME]: cookie } });

test('sesión firmada: ida y vuelta devuelve la misma sesión', () => {
  const session = makeSession();
  assert.deepEqual(verifySessionToken(signSession(session)), session);
});

test('una cookie en JSON plano (sin firma) se rechaza', () => {
  assert.equal(verifySessionToken(JSON.stringify(makeSession())), null);
  assert.equal(verifySessionToken(encodeURIComponent(JSON.stringify(makeSession()))), null);
});

test('alterar el contenido invalida la firma (no se puede escalar al user.id de otro)', () => {
  const [payload, signature] = signSession(makeSession()).split('.') as [string, string];
  const forged = makeSession();
  forged.user.id = 'otro-usuario';
  const forgedPayload = Buffer.from(JSON.stringify(forged)).toString('base64url');
  assert.equal(verifySessionToken(`${forgedPayload}.${signature}`), null);
  assert.equal(verifySessionToken(`${payload}.${signature.slice(0, -2)}AA`), null);
  assert.equal(verifySessionToken(`${payload}.`), null);
});

test('una firma hecha con otra clave se rechaza', () => {
  const token = signSession(makeSession());
  const original = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'otra-clave-distinta-'.padEnd(48, 'y');
  try {
    assert.equal(verifySessionToken(token), null);
  } finally {
    process.env.SESSION_SECRET = original;
  }
});

test('sesión expirada o basura se rechazan', () => {
  assert.equal(verifySessionToken(signSession(makeSession({ expiresAt: new Date(Date.now() - 1000).toISOString() }))), null);
  assert.equal(verifySessionToken(signSession(makeSession({ expiresAt: 'no-es-fecha' }))), null);
  for (const junk of [undefined, null, '', 'abc', '.', 'a.b.c', 42, {}]) {
    assert.equal(verifySessionToken(junk), null, String(junk));
  }
});

test('sin SESSION_SECRET válido firmar y verificar fallan cerrado', () => {
  const original = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = 'corta';
  try {
    assert.throws(() => signSession(makeSession()));
    assert.throws(() => verifySessionToken('a.b'));
  } finally {
    process.env.SESSION_SECRET = original;
  }
});

test('validateEnv exige SESSION_SECRET de al menos 32 caracteres', () => {
  assert.deepEqual(validateEnv(GOOD_ENV), []);
  assert.ok(validateEnv({ ...GOOD_ENV, SESSION_SECRET: undefined }).some(e => e.includes('SESSION_SECRET')));
  assert.ok(validateEnv({ ...GOOD_ENV, SESSION_SECRET: 'corta' }).some(e => e.includes('32')));
  assert.ok(validateEnv({
    ...GOOD_ENV,
    EMAIL_PROVIDER: 'gmail-smtp',
    GMAIL_APP_PASSWORD: 'too-short',
  }).some(e => e.includes('GMAIL_APP_PASSWORD')));
  assert.deepEqual(validateEnv({
    ...GOOD_ENV,
    EMAIL_PROVIDER: 'gmail-smtp',
    GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
  }), []);
});

test('validateEnv no bloquea login/session por correo no configurado', () => {
  assert.deepEqual(validateEnv({ ...GOOD_ENV, NODE_ENV: 'production' }), []);
  assert.ok(validateEnv({ ...GOOD_ENV, EMAIL_PROVIDER: 'invalid' }).some(e => e.includes('EMAIL_PROVIDER')));
  const gmailRecommendations = recommendedInProduction({ EMAIL_PROVIDER: 'gmail-smtp' });
  assert.ok(gmailRecommendations.includes('GMAIL_USER'));
  assert.ok(gmailRecommendations.includes('GMAIL_APP_PASSWORD'));
  assert.ok(!gmailRecommendations.includes('RESEND_API_KEY'));
  const resendRecommendations = recommendedInProduction({ EMAIL_PROVIDER: 'resend' });
  assert.ok(resendRecommendations.includes('RESEND_API_KEY'));
  assert.ok(resendRecommendations.includes('EMAIL_FROM'));
});

test('requireAuth: sin cookie, con cookie falsificada o con usuario inexistente → 401', async () => {
  const requireAuth = createRequireAuth(async id => (id === 'u1' ? { companyIds: ['c1'] } : null));
  const cases: Array<[string, any]> = [
    ['sin cookie', reqWith()],
    ['JSON plano falsificado', reqWith(JSON.stringify(makeSession()))],
    ['firmada pero usuario ya no existe', reqWith(signSession(makeSession({ user: { ...makeSession().user, id: 'fantasma' } })))],
  ];
  for (const [label, req] of cases) {
    const res = fakeRes();
    let nextCalled = false;
    await requireAuth(req, res, () => { nextCalled = true; });
    assert.equal(res.statusCode, 401, label);
    assert.equal(nextCalled, false, label);
  }
});

test('requireAuth: usa las asignaciones actuales y elimina los roles globales de una cookie anterior', async () => {
  const requireAuth = createRequireAuth(async () => ({ companyIds: ['c1', 'c-nueva'] }));
  const staleSession = makeSession({}, ['c1']) as AuthSession & {
    user: AuthSession['user'] & { roles: string[] };
  };
  staleSession.user.roles = ['admin'];
  const req = reqWith(signSession(staleSession));
  const res = fakeRes();
  let nextCalled = false;
  await requireAuth(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.deepEqual(req.authSession.user.companyIds, ['c1', 'c-nueva']);
  assert.equal('roles' in req.authSession.user, false);
});

test('requireAuth: un acceso revocado en la BD se respeta aunque la cookie siga vigente', async () => {
  const requireAuth = createRequireAuth(async () => ({ companyIds: [] }));
  const req = reqWith(signSession(makeSession({}, ['c1'])));
  await requireAuth(req, fakeRes(), () => {});
  assert.deepEqual(req.authSession.user.companyIds, []);
});

test('requireAuth: un fallo de la BD se propaga como error, no como acceso', async () => {
  const requireAuth = createRequireAuth(async () => { throw new Error('mongo caído'); });
  let received: unknown;
  await requireAuth(reqWith(signSession(makeSession())), fakeRes(), (err?: unknown) => { received = err; });
  assert.match(String((received as Error)?.message), /mongo caído/);
});

test('guard de empresa: sin sesión 401; empresa ajena 403; propia pasa', async () => {
  const run = async (req: any) => {
    const res = fakeRes();
    let result: unknown = 'sin-next';
    companyParamGuard(req, res, (err?: unknown) => { result = err ?? 'ok'; }, req.params.id);
    await new Promise(resolve => setImmediate(resolve));
    return { res, result };
  };

  const noSession = await run({ params: { id: 'c1' } });
  assert.equal(noSession.res.statusCode, 401);

  const foreign = await run({ params: { id: 'c-ajena' }, authSession: makeSession({}, ['c1']) });
  assert.equal((foreign.result as { status?: number }).status, 403);

  const own = await run({ params: { id: 'c1' }, authSession: makeSession({}, ['c1']) });
  assert.equal(own.result, 'ok');
});
