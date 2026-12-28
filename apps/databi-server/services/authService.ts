import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { OAuth2Client } from 'google-auth-library';
import {
  type AccountOverviewResponse,
  type AuthenticatedUser,
  type AuthSession,
  type LocalLoginPayload,
  type LoginResponse,
  type GetSessionResponse,
  type GoogleAuthStartResponse,
  type RegisterPayload,
  type RegisterResponse,
} from '@ikxvxn/databi-sharedtypes';
import { User } from '../models/userModel.js';
import { Organization } from '../models/organizationModel.js';
import { getGoogleAuthConfig } from '../config/runtimeConfig.js';
import { AppError } from '../utils/appError.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import * as userService from './userService.js';
import { issueVerificationEmail } from './emailVerificationService.js';
import { isMailConfigured } from '../utils/mailer.js';
import { isSessionRevoked, SESSION_TTL_MS } from '../utils/sessionRevocation.js';
import { recordUserActivity } from './userActivityLogService.js';
import {
  cleanupUnverifiedOrganization,
  createOrganizationForAccount,
  getCompanyIdsForUser,
  listAccountMemberships,
} from './authorizationService.js';

const googleConfig = getGoogleAuthConfig();
const googleClient = new OAuth2Client(
  googleConfig.clientId,
  googleConfig.clientSecret,
  googleConfig.redirectUri
);

// ─── Helpers ────────────────────────────────────────────────────────────────

async function buildSession(user: InstanceType<typeof User>): Promise<AuthSession> {
  return {
    user: {
      id: String(user._id),
      email: user.email,
      name: user.name,
      ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
      companyIds: await getCompanyIdsForUser(String(user._id)),
      provider: user.provider,
    } satisfies AuthenticatedUser,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    provider: user.provider,
  };
}

export async function getAccountOverview(
  userId: string,
  lang?: string
): Promise<AccountOverviewResponse> {
  const t = getServerTexts(lang);
  const user = await User.findById(userId)
    .select('name email avatarUrl provider emailVerified passwordHash')
    .exec();
  assertOrThrow(user, 401, t.AUTH_SESSION_REQUIRED);
  const [memberships, ownedOrg] = await Promise.all([
    listAccountMemberships(userId),
    Organization.exists({ ownerUserId: userId }),
  ]);

  return {
    user: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
      provider: user.provider,
      emailVerified: user.emailVerified !== false,
      hasPassword: Boolean(user.passwordHash),
    },
    memberships,
    isOrganizationOwner: Boolean(ownedOrg),
  };
}

export async function updateAccountName(userId: string, name: string, lang?: string): Promise<void> {
  const t = getServerTexts(lang);
  const updatedUser = await User.findOneAndUpdate(
    { _id: userId },
    { $set: { name: name.trim() } },
    { runValidators: true, new: false }
  ).select('_id name').exec();
  assertOrThrow(updatedUser, 401, t.AUTH_SESSION_REQUIRED);
  if (updatedUser.name !== name.trim()) {
    await recordUserActivity({
      targetUserId: userId,
      actor: { type: 'user', id: userId },
      actionCode: 'managed_user.updated',
      resourceLabel: name.trim(),
      changes: [{
        id: 'name',
        field: 'name',
        before: updatedUser.name,
        after: name.trim(),
      }],
    });
  }
}

// ─── Google OAuth ─────────────────────────────────────────────────────────────

export function getGoogleAuthUrl(state: string): GoogleAuthStartResponse {
  const url = googleClient.generateAuthUrl({
    access_type: 'offline',
    scope: ['openid', 'email', 'profile'],
    state,
    prompt: 'consent',
  });
  return { redirectUrl: url };
}

export async function handleGoogleCallback(code: string): Promise<LoginResponse> {
  const t = getServerTexts();

  // Intercambiar código por tokens
  const { tokens } = await googleClient.getToken(code);
  assertOrThrow(tokens.id_token, 401, t.AUTH_INVALID_TOKEN);

  // Verificar y decodificar el id_token
  const idToken = tokens.id_token!;
  const audience = googleConfig.clientId;
  assertOrThrow(audience, 500, 'GOOGLE_CLIENT_ID no configurado');
  const loginTicket = await googleClient.verifyIdToken({ idToken, audience });
  const payload = loginTicket.getPayload();
  assertOrThrow(payload, 401, t.AUTH_INVALID_TOKEN);

  const { sub: googleId, email, name, picture } = payload;
  assertOrThrow(email, 401, t.AUTH_EMAIL_REQUIRED);
  assertOrThrow(payload.email_verified === true, 403, t.AUTH_GOOGLE_EMAIL_UNVERIFIED);

  // Validar dominio corporativo único
  const domain = email.split('@')[1];
  assertOrThrow(domain === googleConfig.allowedDomain, 403, t.AUTH_DOMAIN_NOT_ALLOWED);

  // Buscar o crear usuario
  let user = await User.findOne({ email });

  if (!user) {
    // Primera vez: el usuario debe existir previamente (creado por el dueño)
    // En esta fase lanzamos 403 si no existe
    assertOrThrow(false, 403, t.AUTH_USER_NOT_PROVISIONED);
  }

  // Actualizar campos de Google si es primera login con Google
  if (!user.googleId) {
    user.googleId = googleId;
    user.provider = 'google';
    if (picture) user.avatarUrl = picture;
  }
  if (payload.email_verified === true && user.emailVerified !== true) {
    user.emailVerified = true;
  }

  // Actualizar último login
  user.lastLogin = new Date();
  user.loginTries = 0;
  await user.save();

  const session = await buildSession(user);
  await recordUserActivity({
    targetUserId: String(user._id),
    actor: { type: 'user', id: String(user._id) },
    actionCode: 'auth.login.succeeded',
    result: 'success',
    resourceLabel: user.name || user.email,
  });
  return { ok: true, session };
}

// Hash bcrypt válido usado cuando el usuario no existe o no tiene contraseña local,
// evitando un oráculo de temporización al enumerar correos.
const DUMMY_PASSWORD_HASH = '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

// ─── Login local ─────────────────────────────────────────────────────────────

export async function loginWithPassword(payload: LocalLoginPayload): Promise<LoginResponse> {
  const t = getServerTexts();
  const { email, password } = payload;

  const user = await User.findOne({ email });
  if (!user) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    assertOrThrow(false, 401, t.AUTH_INVALID_CREDENTIALS);
  }
  if (!user.passwordHash) {
    await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
    await recordUserActivity({
      targetUserId: String(user._id),
      actionCode: 'auth.login.failed',
      result: 'failure',
      resourceLabel: user.name || user.email,
    });
    assertOrThrow(false, 401, t.AUTH_INVALID_CREDENTIALS);
  }

  // Incrementar intentos fallidos antes de verificar
  const isValid = await bcrypt.compare(password, user.passwordHash!);

  if (!isValid) {
    user.loginTries += 1;
    await user.save();
    await recordUserActivity({
      targetUserId: String(user._id),
      actionCode: 'auth.login.failed',
      result: 'failure',
      resourceLabel: user.name || user.email,
    });
    assertOrThrow(false, 401, t.AUTH_INVALID_CREDENTIALS);
  }

  // Solo se revela que falta verificar a quien demostró conocer la contraseña: así este mensaje
  // no sirve para averiguar qué correos están registrados.
  if (user.emailVerified === false) {
    await recordUserActivity({
      targetUserId: String(user._id),
      actionCode: 'auth.login.failed',
      result: 'failure',
      resourceLabel: user.name || user.email,
    });
    throw new AppError(t.AUTH_EMAIL_NOT_VERIFIED, 403, { code: 'AUTH_EMAIL_NOT_VERIFIED' });
  }

  user.lastLogin = new Date();
  user.loginTries = 0;
  await user.save();

  const session = await buildSession(user);
  await recordUserActivity({
    targetUserId: String(user._id),
    actor: { type: 'user', id: String(user._id) },
    actionCode: 'auth.login.succeeded',
    result: 'success',
    resourceLabel: user.name || user.email,
  });
  return { ok: true, session };
}

export async function registerUserAccount(
  payload: RegisterPayload,
  lang?: string
): Promise<RegisterResponse> {
  const t = getServerTexts(lang);

  assertOrThrow(isMailConfigured(), 503, t.AUTH_MAIL_UNAVAILABLE);
  await userService.releaseUnverifiedEmail(payload.email);
  const user = await userService.createUnassignedUser(
    payload.email,
    payload.name,
    payload.password
  );
  let organizationId: mongoose.Types.ObjectId | undefined;
  try {
    const organization = await createOrganizationForAccount(payload.name, String(user._id));
    organizationId = organization._id as mongoose.Types.ObjectId;
    await User.updateOne({ _id: user._id }, { $set: { organizationId } }).exec();
    await issueVerificationEmail(String(user._id), lang);
  } catch (error) {
    await User.deleteOne({ _id: user._id }).exec().catch(() => undefined);
    if (organizationId) {
      await cleanupUnverifiedOrganization(organizationId).catch(() => undefined);
    }
    throw error;
  }
  return { ok: true, verificationRequired: true, email: user.email };
}

export async function refreshSession(session: AuthSession): Promise<AuthSession | null> {
  const user = mongoose.isValidObjectId(session.user.id)
    ? await User.findById(session.user.id)
        .select('name email emailVerified sessionsValidAfter')
        .lean()
    : null;
  if (!user || user.emailVerified === false || isSessionRevoked(session, user.sessionsValidAfter)) {
    return null;
  }
  const { roles: _legacyRoles, ...authenticatedUser } = session.user as AuthSession['user'] & {
    roles?: unknown;
  };
  return {
    ...session,
    user: {
      ...authenticatedUser,
      name: user.name,
      email: user.email,
      companyIds: await getCompanyIdsForUser(session.user.id),
    },
  };
}
// ─── Sesión ───────────────────────────────────────────────────────────────────

export function buildGetSessionResponse(
  session: AuthSession | null,
  authzRevision?: string
): GetSessionResponse {
  return {
    authenticated: session !== null,
    session,
    ...(authzRevision ? { authzRevision } : {}),
  };
}
