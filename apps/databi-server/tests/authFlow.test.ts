import assert from 'node:assert/strict';
import test from 'node:test';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { OAuth2Client } from 'google-auth-library';

process.env.ENCRYPTION_KEY ??= '00'.repeat(32);
process.env.ENCRYPTION_IV ??= '00'.repeat(16);
process.env.GOOGLE_CLIENT_ID = 'test-google-client';
process.env.GOOGLE_ALLOWED_DOMAIN = 'example.com';

const { User, SALT_ROUNDS } = await import('../models/userModel.js');
const {
  acceptAccountInvitation,
  issueVerificationEmail,
  verifyEmailToken,
} = await import(
  '../services/emailVerificationService.js'
);
const userService = await import('../services/userService.js');
const { requestPasswordReset, changePassword } = await import('../services/passwordResetService.js');
const {
  getAccountOverview,
  updateAccountName,
  handleGoogleCallback,
  loginWithPassword,
  registerUserAccount,
} = await import('../services/authService.js');
const { Organization } = await import('../models/organizationModel.js');
const { AuthorizationRole } = await import('../models/authorizationModels.js');
const { hashVerificationToken, RESEND_COOLDOWN_MS } = await import('../utils/emailVerification.js');
const { setMailTransport } = await import('../utils/mailer.js');
const { getServerTexts } = await import('../i18n/index.js');

async function withDatabase<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const server = await MongoMemoryServer.create();
  await mongoose.connect(server.getUri(), { dbName: name });
  try {
    return await fn();
  } finally {
    await mongoose.disconnect();
    await server.stop();
  }
}

function extractToken(text: string): string {
  const token = /#token=([A-Za-z0-9_-]{43})/.exec(text)?.[1];
  assert.ok(token, 'el correo debe contener el token en el fragmento de la URL');
  return token;
}

test('verificación: envía, respeta cooldown, permite reintento tras fallo y consume una sola vez', async () => {
  await withDatabase('email_verification_flow', async () => {
    const sent: Array<{ text: string }> = [];
    setMailTransport(async message => {
      sent.push({ text: message.text });
    });
    try {
      const user = await User.create({
        name: 'Usuario de prueba',
        email: 'verification@example.com',
        passwordHash: 'hash',
        provider: 'local',
        companyIds: [],
        emailVerified: false,
      });

      assert.equal(await issueVerificationEmail(String(user._id)), true);
      assert.equal(await issueVerificationEmail(String(user._id)), false);
      assert.equal(sent.length, 1);

      const firstState = await User.findById(user._id).lean();
      assert.ok(firstState?.emailVerification?.tokenHash);
      assert.ok(firstState?.emailVerification?.expiresAt);
      assert.notEqual(firstState.emailVerification.tokenHash, extractToken(sent[0].text));

      setMailTransport(async () => {
        throw new Error('transport unavailable');
      });
      await User.updateOne(
        { _id: user._id },
        { $set: { 'emailVerification.sentAt': new Date(Date.now() - RESEND_COOLDOWN_MS - 1) } }
      );
      await assert.rejects(issueVerificationEmail(String(user._id)), /transport unavailable/);
      const failedState = await User.findById(user._id).lean();
      assert.equal(failedState?.emailVerification?.sentAt, undefined);

      setMailTransport(async message => {
        sent.push({ text: message.text });
      });
      assert.equal(await issueVerificationEmail(String(user._id)), true);
      const token = extractToken(sent[1].text);
      assert.equal(hashVerificationToken(token).length, 64);

      await verifyEmailToken(token);
      const verified = await User.findById(user._id).lean();
      assert.equal(verified?.emailVerified, true);
      await assert.rejects(verifyEmailToken(token), error => {
        assert.equal((error as { code?: string }).code, 'AUTH_VERIFICATION_TOKEN_INVALID');
        return true;
      });
    } finally {
      setMailTransport(null);
    }
  });
});

test('invitación: permite crear contraseña desde un token de un solo uso y verifica el correo', async () => {
  await withDatabase('account_invitation_flow', async () => {
    const sent: Array<{ subject: string; text: string }> = [];
    setMailTransport(async message => {
      sent.push({ subject: message.subject, text: message.text });
    });
    try {
      const invited = await userService.createInvitedUser(
        'invited@example.com',
        'Invited User'
      );
      assert.equal(invited.passwordHash, null);
      assert.equal(invited.emailVerified, false);

      assert.equal(await issueVerificationEmail(String(invited._id)), true);
      assert.match(sent[0].subject, /crea tu contraseña/i);
      assert.match(sent[0].text, /\/auth\/accept-invitation#token=/);
      const token = extractToken(sent[0].text);

      await assert.rejects(verifyEmailToken(token), error => {
        assert.equal((error as { code?: string }).code, 'AUTH_VERIFICATION_TOKEN_INVALID');
        return true;
      });
      await assert.rejects(acceptAccountInvitation(token, 'short'), (error: { status?: number }) =>
        error.status === 400
      );
      assert.ok(await User.exists({
        _id: invited._id,
        emailVerified: false,
        'emailVerification.tokenHash': hashVerificationToken(token),
      }));

      await acceptAccountInvitation(token, 'Q7!river-Lamp-84');
      const accepted = await User.findById(invited._id).lean();
      assert.equal(accepted?.emailVerified, true);
      assert.ok(accepted?.passwordHash);
      assert.equal(accepted?.emailVerification, undefined);
      const login = await loginWithPassword({
        email: 'invited@example.com',
        password: 'Q7!river-Lamp-84',
      });
      assert.equal(login.session.user.email, 'invited@example.com');
      await assert.rejects(acceptAccountInvitation(token, 'Q7!river-Lamp-84'), error => {
        assert.equal((error as { code?: string }).code, 'AUTH_INVITATION_TOKEN_INVALID');
        return true;
      });

      const expiredInvite = await userService.createInvitedUser(
        'expired-invitation@example.com',
        'Expired Invite'
      );
      await issueVerificationEmail(String(expiredInvite._id));
      const expiredToken = extractToken(sent[1].text);
      await User.updateOne(
        { _id: expiredInvite._id },
        { $set: { 'emailVerification.expiresAt': new Date(Date.now() - 1) } }
      );
      await assert.rejects(
        acceptAccountInvitation(expiredToken, 'Q7!river-Lamp-84'),
        error => {
          assert.equal((error as { code?: string }).code, 'AUTH_INVITATION_TOKEN_INVALID');
          return true;
        }
      );
      assert.ok(await User.exists({
        _id: expiredInvite._id,
        emailVerified: false,
        passwordHash: null,
      }));
    } finally {
      setMailTransport(null);
    }
  });
});

test('recuperación: no envía a cuentas inexistentes ni OAuth-only y conserva un envío genérico', async () => {
  await withDatabase('password_reset_flow', async () => {
    const sent: string[] = [];
    setMailTransport(async message => {
      sent.push(message.to);
    });
    try {
      await User.create([
        {
          name: 'Usuario local',
          email: 'reset@example.com',
          passwordHash: 'hash',
          provider: 'local',
          companyIds: [],
          emailVerified: true,
        },
        {
          name: 'Usuario Google',
          email: 'google@example.com',
          passwordHash: null,
          provider: 'google',
          companyIds: [],
          emailVerified: true,
        },
      ]);

      await requestPasswordReset('missing@example.com');
      await requestPasswordReset('google@example.com');
      assert.deepEqual(sent, []);

      await requestPasswordReset('reset@example.com');
      await requestPasswordReset('reset@example.com');
      assert.deepEqual(sent, ['reset@example.com']);
    } finally {
      setMailTransport(null);
    }
  });
});

test('cambio autenticado: verifica la contraseña actual, actualiza el hash y revoca sesiones anteriores', async () => {
  await withDatabase('authenticated_password_change', async () => {
    const sent: string[] = [];
    setMailTransport(async message => {
      sent.push(message.to);
    });
    try {
      const currentPassword = 'temporary-password';
      const newPassword = 'Q7!river-Lamp-84';
      const user = await User.create({
        name: 'Usuario de cambio',
        email: 'password-change@example.com',
        passwordHash: await bcrypt.hash(currentPassword, SALT_ROUNDS),
        provider: 'local',
        companyIds: [],
        emailVerified: true,
        loginTries: 3,
      });

      await assert.rejects(
        changePassword(String(user._id), 'incorrecta', newPassword),
        error => (error as { code?: string }).code === 'AUTH_CURRENT_PASSWORD_INCORRECT'
      );
      assert.equal(sent.length, 0);

      const originalHash = (await User.findById(user._id).lean())?.passwordHash;
      await assert.rejects(
        changePassword(String(user._id), currentPassword, '123'),
        error => (error as { status?: number }).status === 400
      );
      assert.equal((await User.findById(user._id).lean())?.passwordHash, originalHash);
      assert.equal(sent.length, 0);

      await changePassword(String(user._id), currentPassword, newPassword);
      await assert.rejects(
        changePassword(String(user._id), newPassword, newPassword),
        error => (error as { code?: string }).code === 'AUTH_PASSWORD_REUSED'
      );
      const changed = await User.findById(user._id).lean();
      assert.ok(changed?.passwordHash);
      assert.ok(await bcrypt.compare(newPassword, changed.passwordHash));
      assert.ok(changed?.passwordChangedAt);
      assert.ok(changed?.sessionsValidAfter);
      assert.equal(changed?.loginTries, 0);
      assert.deepEqual(sent, ['password-change@example.com']);

      const oauthOnly = await User.create({
        name: 'Usuario Google',
        email: 'oauth-password-change@example.com',
        passwordHash: null,
        provider: 'google',
        companyIds: [],
        emailVerified: true,
      });
      await assert.rejects(
        changePassword(String(oauthOnly._id), 'cualquiera', newPassword),
        error => (error as { code?: string }).code === 'AUTH_PASSWORD_CHANGE_UNAVAILABLE'
      );
    } finally {
      setMailTransport(null);
    }
  });
});

test('cuenta: actualiza el nombre propio y lo devuelve en el resumen de cuenta', async () => {
  await withDatabase('account_name_update', async () => {
    const user = await User.create({
      name: 'Nombre anterior',
      email: 'account-name@example.com',
      passwordHash: null,
      provider: 'google',
      companyIds: [],
      emailVerified: true,
    });

    await updateAccountName(String(user._id), '  Nombre actualizado  ');
    const overview = await getAccountOverview(String(user._id));
    assert.equal(overview.user.name, 'Nombre actualizado');
    assert.equal(overview.user.email, 'account-name@example.com');
  });
});

test('Google: rechaza correo no verificado, dominio no permitido y usuario no provisionado; vincula uno existente', async () => {
  const originalGetToken = OAuth2Client.prototype.getToken;
  const originalVerifyIdToken = OAuth2Client.prototype.verifyIdToken;
  let payload = {
    sub: 'google-user-1',
    email: 'person@example.com',
    email_verified: true,
    name: 'Persona Google',
  };
  OAuth2Client.prototype.getToken = async function () {
    return { tokens: { id_token: 'test-id-token' } };
  } as typeof OAuth2Client.prototype.getToken;
  OAuth2Client.prototype.verifyIdToken = async function () {
    return { getPayload: () => payload };
  } as typeof OAuth2Client.prototype.verifyIdToken;

  try {
    await withDatabase('google_auth_flow', async () => {
      const texts = getServerTexts();

      payload = { ...payload, email_verified: false };
      await assert.rejects(handleGoogleCallback('code'), error => {
        assert.equal((error as { status?: number }).status, 403);
        assert.equal((error as { message?: string }).message, texts.AUTH_GOOGLE_EMAIL_UNVERIFIED);
        return true;
      });

      payload = { ...payload, email: 'person@other.example', email_verified: true };
      await assert.rejects(handleGoogleCallback('code'), error => {
        assert.equal((error as { status?: number }).status, 403);
        assert.equal((error as { message?: string }).message, texts.AUTH_DOMAIN_NOT_ALLOWED);
        return true;
      });

      payload = { ...payload, email: 'person@example.com' };
      await assert.rejects(handleGoogleCallback('code'), error => {
        assert.equal((error as { status?: number }).status, 403);
        assert.equal((error as { message?: string }).message, texts.AUTH_USER_NOT_PROVISIONED);
        return true;
      });

      const user = await User.create({
        name: 'Persona provisionada',
        email: 'person@example.com',
        passwordHash: 'hash',
        provider: 'local',
        companyIds: [],
        emailVerified: true,
      });
      const response = await handleGoogleCallback('code');
      assert.equal(response.ok, true);
      const linked = await User.findById(user._id).lean();
      assert.equal(linked?.googleId, 'google-user-1');
      assert.equal(linked?.provider, 'google');
    });
  } finally {
    OAuth2Client.prototype.getToken = originalGetToken;
    OAuth2Client.prototype.verifyIdToken = originalVerifyIdToken;
  }
});

test('registro: cada cuenta nueva crea su Compañía (Organization) con los 4 roles iniciales y limpia huérfanas al liberar correo no verificado', async () => {
  await withDatabase('register_organization_flow', async () => {
    setMailTransport(async () => undefined);
    try {
      const response = await registerUserAccount({
        name: 'Fundador Compañía',
        email: 'founder@example.com',
        password: 'Q7!river-Lamp-84',
      });
      assert.equal(response.ok, true);
      const user = await User.findOne({ email: 'founder@example.com' }).lean();
      assert.ok(user?.organizationId);
      const org = await Organization.findById(user.organizationId).lean();
      assert.ok(org?.rolesSeededAt);
      const roles = await AuthorizationRole.find({ organizationId: org._id }).lean();
      assert.equal(roles.find(r => r.key === 'admin')?.name, 'Administrador');
      assert.equal(roles.length, 4);

      await userService.releaseUnverifiedEmail('founder@example.com');
      assert.equal(await Organization.exists({ _id: org._id }), null);
      assert.equal(await AuthorizationRole.countDocuments({ organizationId: org._id }), 0);
    } finally {
      setMailTransport(null);
    }
  });
});
