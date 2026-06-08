import crypto from 'crypto';
import bcrypt from 'bcrypt';
import { Types } from 'mongoose';
import { OAuth2Client } from 'google-auth-library';
import {
  type AuthenticatedUser,
  type AuthSession,
  type LocalLoginPayload,
  type LoginResponse,
  type GetSessionResponse,
  type GoogleAuthStartResponse,
  type RegisterPayload,
  type RegisterResponse,
  CompanyTypeEnum,
} from '@ikxvxn/databi-sharedtypes';
import { User, SALT_ROUNDS } from '../models/userModel.ts';
import { Company } from '../models/companyModel.ts';
import { assertOrThrow } from '../utils/errorHandlerUtils.ts';
import { getServerTexts } from '../i18n/index.ts';
import * as companyService from './companyService.ts';
import * as userService from './userService.ts';

const googleClient = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const ALLOWED_DOMAIN = process.env.GOOGLE_ALLOWED_DOMAIN ?? '';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

// ─── Helpers ────────────────────────────────────────────────────────────────

function buildSession(user: InstanceType<typeof User>): AuthSession {
  return {
    user: {
      id: String(user._id),
      email: user.email,
      name: user.name,
      ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
      companyIds: (user.companyIds ?? []).map(String),
      roles: user.roles,
      provider: user.provider,
    } satisfies AuthenticatedUser,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    provider: user.provider,
  };
}

// ─── Google OAuth ─────────────────────────────────────────────────────────────

export function getGoogleAuthUrl(): GoogleAuthStartResponse {
  const state = crypto.randomBytes(16).toString('hex');
  const url = googleClient.generateAuthUrl({
    access_type: 'offline',
    scope: ['openid', 'email', 'profile'],
    state,
    prompt: 'consent',
  });
  return { redirectUrl: url };
}

export async function handleGoogleCallback(
  code: string
): Promise<LoginResponse> {
  const t = getServerTexts();

  // Intercambiar código por tokens
  const { tokens } = await googleClient.getToken(code);
  assertOrThrow(tokens.id_token, 401, t.AUTH_INVALID_TOKEN);

  // Verificar y decodificar el id_token
  const idToken = tokens.id_token!;
  const audience = process.env.GOOGLE_CLIENT_ID;
  assertOrThrow(audience, 500, 'GOOGLE_CLIENT_ID no configurado');
  const loginTicket = await googleClient.verifyIdToken({ idToken, audience });
  const payload = loginTicket.getPayload();
  assertOrThrow(payload, 401, t.AUTH_INVALID_TOKEN);

  const { sub: googleId, email, name, picture } = payload;
  assertOrThrow(email, 401, t.AUTH_EMAIL_REQUIRED);

  // Validar dominio corporativo único
  const domain = email.split('@')[1];
  assertOrThrow(
    domain === ALLOWED_DOMAIN,
    403,
    t.AUTH_DOMAIN_NOT_ALLOWED
  );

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
    await user.save();
  }

  // Actualizar último login
  user.lastLogin = new Date();
  user.loginTries = 0;
  await user.save();

  return { ok: true, session: buildSession(user) };
}

// ─── Login local ─────────────────────────────────────────────────────────────

export async function loginWithPassword(
  payload: LocalLoginPayload
): Promise<LoginResponse> {
  const t = getServerTexts();
  const { email, password } = payload;

  const user = await User.findOne({ email });
  assertOrThrow(user, 401, t.AUTH_INVALID_CREDENTIALS);
  assertOrThrow(user.passwordHash, 401, t.AUTH_INVALID_CREDENTIALS);

  // Incrementar intentos fallidos antes de verificar
  const isValid = await bcrypt.compare(password, user.passwordHash!);

  if (!isValid) {
    user.loginTries += 1;
    await user.save();
    assertOrThrow(false, 401, t.AUTH_INVALID_CREDENTIALS);
  }

  user.lastLogin = new Date();
  user.loginTries = 0;
  await user.save();

  return { ok: true, session: buildSession(user) };
}
// Flujo atómico de registro del propietario de una nueva compañía
export async function registerOwnerFlow(
  payload: RegisterPayload
): Promise<RegisterResponse> {
  const t = getServerTexts();

  await userService.validateEmailAvailable(payload.email);

  const session = await User.startSession();
  session.startTransaction();

  try {
    // 1. Crear compañía (grupo de negocio) con el negocio inicial embebido
    const company = await companyService.createCompany({
      name: `Grupo de negocio ${payload.businessName}`,
      businesses: [
        {
          _id: new Types.ObjectId(),
          name: payload.businessName,
          companyType: CompanyTypeEnum[payload.companyType] as any,
          economicActivity: payload.economicActivity,
          phone: payload.phone,
          idNumber: payload.idNumber,
          geo: {
            provinceId: payload.provinceId,
            cantonId: payload.cantonId,
            districtId: payload.districtId,
          },
          roles: [],
          accessibleTables: [],
          recipes: [],
          createdAt: new Date(),
        },
      ],
    } as any);

    // 2. Crear usuario propietario vinculado a la compañía
    const users = await userService.createOwner(
      String(company._id),
      payload,
      session
    );

    await session.commitTransaction();

    return { ok: true, session: buildSession(users!) };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    await session.endSession();
  }
}
// ─── Sesión ───────────────────────────────────────────────────────────────────

export function buildGetSessionResponse(
  session: AuthSession | null
): GetSessionResponse {
  return {
    authenticated: session !== null,
    session,
  };
}
