import assert from 'node:assert/strict';
import test from 'node:test';
import type { AuthSession } from '@ikxvxn/databi-sharedtypes';
import nodemailer from 'nodemailer';

process.env.SESSION_SECRET = 'secreto-de-prueba-'.padEnd(48, 'x');
process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);

const {
  buildVerificationUrl,
  generateVerificationToken,
  hashVerificationToken,
  isWellFormedToken,
} = await import('../utils/emailVerification.js');
const { escapeHtml, verificationEmail } = await import('../utils/emailTemplates.js');
const { checkEmailDomainMailSupport } = await import('../utils/emailDomainValidation.js');
const { isMailConfigured, sendMail, setMailTransport } = await import('../utils/mailer.js');
const { signSession } = await import('../utils/sessionToken.js');
const { SESSION_COOKIE_NAME } = await import('../utils/sessionUtils.js');
const { createRequireAuth } = await import('../middlewares/requireAuth.js');

function withEnv(values: Record<string, string | undefined>, fn: () => void | Promise<void>) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(values)) previous[key] = process.env[key];
  const restore = () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return Promise.resolve(fn()).finally(restore);
}

test('los tokens son aleatorios, de 256 bits y solo se guarda su hash', () => {
  const a = generateVerificationToken();
  const b = generateVerificationToken();
  assert.notEqual(a.token, b.token);
  assert.ok(isWellFormedToken(a.token));
  assert.equal(a.tokenHash, hashVerificationToken(a.token));
  assert.notEqual(a.tokenHash, a.token);
  assert.match(a.tokenHash, /^[0-9a-f]{64}$/);
});

test('MX confirma dominios con correo, incluyendo MX implícito por A/AAAA', async () => {
  const noRecords = () => Object.assign(new Error('no records'), { code: 'ENODATA' });
  assert.equal(await checkEmailDomainMailSupport('user@example.com', 'es', {
    resolveMx: async () => [{ priority: 10, exchange: 'mx.example.com' }],
    resolve4: async () => [],
    resolve6: async () => [],
  }), 'available');
  assert.equal(await checkEmailDomainMailSupport('user@example.com', 'es', {
    resolveMx: async () => { throw noRecords(); },
    resolve4: async () => ['192.0.2.1'],
    resolve6: async () => { throw noRecords(); },
  }), 'available');
});

test('MX rechaza dominios sin correo y distingue errores DNS temporales', async () => {
  const noRecords = () => Object.assign(new Error('no records'), { code: 'ENODATA' });
  await assert.rejects(
    checkEmailDomainMailSupport('user@example.invalid', 'es', {
      resolveMx: async () => { throw noRecords(); },
      resolve4: async () => { throw noRecords(); },
      resolve6: async () => { throw noRecords(); },
    }),
    (error: { status?: number; message?: string }) =>
      error.status === 400 && error.message?.includes('dominio del correo')
  );
  assert.equal(await checkEmailDomainMailSupport('user@gmail.com', 'es', {
    resolveMx: async () => {
      throw Object.assign(new Error('DNS resolver unavailable'), { code: 'ECONNREFUSED' });
    },
    resolve4: async () => [],
    resolve6: async () => [],
  }), 'unavailable');
  assert.equal(await checkEmailDomainMailSupport('user@example.com', 'es', {
    resolveMx: async () => {
      throw Object.assign(new Error('temporary DNS failure'), { code: 'ETIMEOUT' });
    },
    resolve4: async () => [],
    resolve6: async () => [],
  }), 'unavailable');
  await assert.rejects(
    checkEmailDomainMailSupport('user@example.com', 'es', {
      resolveMx: async () => [{ priority: 0, exchange: '.' }],
      resolve4: async () => { throw noRecords(); },
      resolve6: async () => { throw noRecords(); },
    }),
    (error: { status?: number }) => error.status === 400
  );
});

test('isWellFormedToken rechaza todo lo que no sea un token exacto (objetos, operadores Mongo, texto)', () => {
  const good = generateVerificationToken().token;
  for (const bad of [
    undefined,
    null,
    123,
    {},
    { $ne: null },
    ['x'],
    '',
    'abc',
    `${good}x`,
    good.slice(1),
    `${good.slice(1)}!`,
  ]) {
    assert.equal(isWellFormedToken(bad), false, JSON.stringify(bad));
  }
  assert.equal(isWellFormedToken(good), true);
});

test('el enlace usa FRONTEND_BASE_URL y pone el token en el fragmento', () => {
  const url = buildVerificationUrl('abc-_123', 'https://app.databi.cr/');
  assert.equal(url, 'https://app.databi.cr/auth/verify-email#token=abc-_123');
  assert.ok(!url.includes('?'), 'el token no debe ir en la query: llegaría a logs y Referer');
});

test('en producción exige https y base configurada; en desarrollo cae a localhost', async () => {
  await withEnv({ NODE_ENV: 'production', FRONTEND_BASE_URL: undefined }, () => {
    assert.throws(() => buildVerificationUrl('t'), /FRONTEND_BASE_URL/);
    assert.throws(() => buildVerificationUrl('t', 'http://app.databi.cr'), /https/);
  });
  await withEnv({ NODE_ENV: 'development', FRONTEND_BASE_URL: undefined }, () => {
    assert.equal(buildVerificationUrl('t'), 'http://localhost:3000/auth/verify-email#token=t');
  });
  assert.throws(() => buildVerificationUrl('t', 'javascript:alert(1)'));
});

test('el correo escapa el nombre del negocio (que escribe el propio usuario)', () => {
  const evil = '<img src=x onerror=alert(1)>"\'&';
  const mail = verificationEmail({
    name: evil,
    url: 'https://a.b/auth/verify-email#token=x',
    ttlHours: 24,
  });
  assert.ok(!mail.html.includes('<img'), 'el HTML no debe contener la etiqueta inyectada');
  assert.ok(mail.html.includes('&lt;img'));
  assert.equal(escapeHtml('<&>"\''), '&lt;&amp;&gt;&quot;&#39;');
  assert.ok(mail.text.includes('https://a.b/auth/verify-email#token=x'));
  assert.ok(mail.html.includes('24 horas'));
});

test('mailer: usa el transporte inyectado', async () => {
  const sent: unknown[] = [];
  setMailTransport(async message => {
    sent.push(message);
  });
  try {
    assert.equal(isMailConfigured(), true);
    await sendMail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' });
    assert.equal(sent.length, 1);
  } finally {
    setMailTransport(null);
  }
});

test('mailer: en producción sin RESEND_API_KEY no está configurado y no envía', async () => {
  await withEnv(
    { NODE_ENV: 'production', RESEND_API_KEY: undefined, EMAIL_FROM: undefined },
    async () => {
      assert.equal(isMailConfigured(), false);
      await assert.rejects(
        sendMail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' }),
        /RESEND_API_KEY/
      );
    }
  );
});

test('mailer: en producción sin EMAIL_FROM no está configurado aunque exista la clave', async () => {
  await withEnv(
    { NODE_ENV: 'production', RESEND_API_KEY: 're_test', EMAIL_FROM: undefined },
    async () => {
      assert.equal(isMailConfigured(), false);
      await assert.rejects(
        sendMail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' }),
        /EMAIL_FROM/
      );
    }
  );
});

test('mailer: Gmail SMTP requiere las variables de aplicación y usa el transporte TLS configurado', async t => {
  const sent: unknown[] = [];
  let smtpOptions: Record<string, unknown> | undefined;
  t.mock.method(nodemailer, 'createTransport', options => {
    smtpOptions = options as Record<string, unknown>;
    return {
      sendMail: async (message: unknown) => {
        sent.push(message);
      },
      close: () => {},
    } as ReturnType<typeof nodemailer.createTransport>;
  });

  await withEnv(
    {
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'gmail-smtp',
      GMAIL_USER: 'databi.test@gmail.com',
      GMAIL_APP_PASSWORD: 'abcdefghijklmnop',
      RESEND_API_KEY: undefined,
      EMAIL_FROM: undefined,
    },
    async () => {
      assert.equal(isMailConfigured(), true);
      await sendMail({ to: 'user@example.com', subject: 'Verifica tu correo', html: '<p>h</p>', text: 't' });
    }
  );

  assert.equal(smtpOptions?.host, 'smtp.gmail.com');
  assert.equal(smtpOptions?.port, 465);
  assert.equal(smtpOptions?.secure, true);
  assert.deepEqual(sent, [{
    from: 'Databi <databi.test@gmail.com>',
    to: 'user@example.com',
    subject: 'Verifica tu correo',
    html: '<p>h</p>',
    text: 't',
  }]);
  setMailTransport(null);

  await withEnv(
    { NODE_ENV: 'production', EMAIL_PROVIDER: 'gmail-smtp', GMAIL_USER: 'databi.test@gmail.com', GMAIL_APP_PASSWORD: undefined },
    () => assert.equal(isMailConfigured(), false)
  );
});

test('mailer: en desarrollo sin clave no falla (imprime en consola)', async () => {
  await withEnv({ NODE_ENV: 'development', RESEND_API_KEY: undefined }, async () => {
    assert.equal(isMailConfigured(), true);
    const original = console.info;
    console.info = () => {};
    try {
      await sendMail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' });
    } finally {
      console.info = original;
    }
  });
});

test('mailer: con clave llama a Resend con Bearer y remitente configurado', async () => {
  const realFetch = globalThis.fetch;
  let captured: { url: string; init: RequestInit } | undefined;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    captured = { url, init };
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  try {
    await withEnv(
      { NODE_ENV: 'production', RESEND_API_KEY: 're_test', EMAIL_FROM: 'Databi <no-reply@x.cr>' },
      async () => {
        await sendMail({ to: 'a@b.com', subject: 'Asunto', html: '<p>h</p>', text: 't' });
      }
    );
    assert.equal(captured?.url, 'https://api.resend.com/emails');
    const headers = captured?.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, 'Bearer re_test');
    const body = JSON.parse(String(captured?.init.body));
    assert.equal(body.from, 'Databi <no-reply@x.cr>');
    assert.deepEqual(body.to, ['a@b.com']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('mailer: un error de Resend se propaga', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response('{"message":"domain not verified"}', { status: 403 })) as typeof fetch;
  try {
    await withEnv(
      { NODE_ENV: 'production', RESEND_API_KEY: 're_test', EMAIL_FROM: 'Databi <no-reply@x.cr>' },
      async () => {
        await assert.rejects(
          sendMail({ to: 'a@b.com', subject: 's', html: 'h', text: 't' }),
          /403/
        );
      }
    );
  } finally {
    globalThis.fetch = realFetch;
  }
});

function sessionTokenFor(userId: string): string {
  const session = {
    user: {
      id: userId,
      email: 'a@b.com',
      name: 'A',
      companyIds: ['c1'],
      provider: 'local',
    },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    provider: 'local',
  } as AuthSession;
  return signSession(session);
}

function run(emailVerified: boolean | undefined) {
  const requireAuth = createRequireAuth(async () => ({
    companyIds: ['c1'],
    emailVerified,
  }));
  const req: any = { cookies: { [SESSION_COOKIE_NAME]: sessionTokenFor('u1') } };
  const res: any = {
    locals: {},
    statusCode: 0,
    body: undefined,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };
  let nextCalled = false;
  return requireAuth(req, res, () => {
    nextCalled = true;
  }).then(() => ({ res, nextCalled }));
}

test('requireAuth: una cuenta pendiente de verificar no pasa aunque tenga cookie', async () => {
  const { res, nextCalled } = await run(false);
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('requireAuth: cuentas verificadas y anteriores a la verificación (campo ausente) sí pasan', async () => {
  assert.equal((await run(true)).nextCalled, true);
  assert.equal((await run(undefined)).nextCalled, true);
});
