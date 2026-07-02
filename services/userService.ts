import bcrypt from 'bcryptjs';
import { type ClientSession } from 'mongoose';
import { User, SALT_ROUNDS } from '../models/userModel.js';
import { type RegisterPayload } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';

const t = getServerTexts();

// ─── Validaciones ───────────────────────────────────────────────────────────

export async function validateEmailAvailable(email: string): Promise<void> {
  const exists = await User.exists({ email: email.toLowerCase() });
  assertOrThrow(!exists, 409, t.AUTH_EMAIL_ALREADY_EXISTS);
}

export async function validateUserExists(email: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  assertOrThrow(user, 401, t.AUTH_INVALID_CREDENTIALS);
  return user;
}

// ─── Creación de usuarios ───────────────────────────────────────────────────
export async function createOwner(
  companyId: string,
  payload: RegisterPayload,
  session: ClientSession
) {
  const passwordHash = await bcrypt.hash(payload.password, SALT_ROUNDS);

  const user = await User.create(
    [
      {
        companyIds: [companyId],
        name: payload.businessName,
        email: payload.email.toLowerCase(),
        passwordHash,
        provider: 'local', // Indica cómo se autenticará el usuario (local vs google). De momento solo local.
        lastLogin: new Date(),
      },
    ],
    { session }
  );

  return user[0];
}

export async function addCompanyToUser(userId: string, companyId: string): Promise<void> {
  await User.findByIdAndUpdate(userId, { $addToSet: { companyIds: companyId } }).exec();
}

// ─── Actualización de usuarios ──────────────────────────────────────────────
export async function updateUserLogin(userId: string) {
  const user = await User.findByIdAndUpdate(
    userId,
    {
      lastLogin: new Date(),
      loginTries: 0,
    },
    { new: true }
  );
  assertOrThrow(user, 401, t.AUTH_INVALID_CREDENTIALS);
  return user;
}

export async function updateUserGoogleProfile(
  userId: string,
  googleId: string,
  avatarUrl?: string
) {
  const updates: Record<string, any> = { googleId, provider: 'google' };
  if (avatarUrl) updates.avatarUrl = avatarUrl;

  const user = await User.findByIdAndUpdate(userId, updates, { new: true });
  assertOrThrow(user, 401, t.AUTH_INVALID_CREDENTIALS);
  return user;
}

export async function incrementLoginTries(email: string) {
  const user = await User.findOneAndUpdate(
    { email: email.toLowerCase() },
    { $inc: { loginTries: 1 } },
    { new: true }
  );
  return user;
}

// ─── Lectura de usuarios ────────────────────────────────────────────────────

export async function getUserById(userId: string) {
  const user = await User.findById(userId);
  assertOrThrow(user, 401, t.AUTH_INVALID_CREDENTIALS);
  return user;
}

export async function getUserByEmail(email: string) {
  return await User.findOne({ email: email.toLowerCase() });
}

export async function getUserByGoogleId(googleId: string) {
  return await User.findOne({ googleId });
}
