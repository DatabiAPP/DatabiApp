import bcrypt from 'bcryptjs';
import type { ClientSession } from 'mongoose';
import { User, SALT_ROUNDS } from '../models/userModel.js';
import { Company } from '../models/companyModel.js';
import { AuthorizationPolicy, AuthorizationRole } from '../models/authorizationModels.js';
import { Organization } from '../models/organizationModel.js';
import { PendingCompanyInvitation } from '../models/pendingCompanyInvitationModel.js';
import { AppError } from '../utils/appError.js';
import { MAX_PAGE_SIZE } from '@ikxvxn/databi-sharedtypes';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import { getServerTexts } from '../i18n/index.js';
import { assertPasswordPolicy } from '../utils/passwordGuard.js';

const t = getServerTexts();

// ─── Validaciones ───────────────────────────────────────────────────────────

// Una cuenta sin verificar nunca pudo iniciar sesión, así que no tiene datos. Si alguien registró
// un correo ajeno (o con un error de tipeo) y no lo confirmó, su dueño real puede registrarse:
// se descarta la cuenta pendiente y su empresa vacía. Una cuenta verificada nunca se toca.
export async function releaseUnverifiedEmail(email: string): Promise<void> {
  const stale = await User.findOne({
    email: email.toLowerCase(),
    provider: 'local',
    emailVerified: false,
  });
  if (!stale) return;
  const deleted = await User.deleteOne({ _id: stale._id, emailVerified: false });
  if (deleted.deletedCount === 0) return;
  for (const companyId of stale.companyIds) {
    const stillUsed = await User.exists({ companyIds: companyId });
    if (!stillUsed) await Company.deleteOne({ _id: companyId });
  }
  if (stale.organizationId) {
    const [otherUser, otherCompany] = await Promise.all([
      User.exists({ organizationId: stale.organizationId }),
      Company.exists({ organizationId: stale.organizationId }),
    ]);
    if (!otherUser && !otherCompany) {
      await AuthorizationRole.deleteMany({ organizationId: stale.organizationId }).exec();
      await AuthorizationPolicy.deleteOne({ organizationId: stale.organizationId }).exec();
      await Organization.deleteOne({ _id: stale.organizationId }).exec();
    }
  }
}

export async function validateEmailAvailable(email: string): Promise<void> {
  const exists = await User.exists({ email: email.toLowerCase() });
  assertOrThrow(!exists, 409, t.AUTH_EMAIL_ALREADY_EXISTS);
}

async function validateEmailHasNoPendingCompanyInvitation(email: string): Promise<void> {
  const pending = await PendingCompanyInvitation.exists({
    email: email.trim().toLowerCase(),
    expiresAt: { $gt: new Date() },
  });
  assertOrThrow(!pending, 409, getServerTexts().AUTH_COMPANY_INVITATION_PENDING);
}

export async function validateUserExists(email: string) {
  const user = await User.findOne({ email: email.toLowerCase() });
  assertOrThrow(user, 401, t.AUTH_INVALID_CREDENTIALS);
  return user;
}

export async function hashUserPassword(
  email: string,
  name: string,
  password: unknown,
  lang?: string
): Promise<string> {
  const normalizedEmail = email.trim().toLowerCase();
  assertPasswordPolicy(
    password,
    { email: normalizedEmail, names: [name] },
    getServerTexts(lang)
  );
  return bcrypt.hash(password, SALT_ROUNDS);
}

// ─── Creación de usuarios ───────────────────────────────────────────────────
export async function createUnassignedUser(
  email: string,
  name: string,
  password: string,
  options: { emailVerified?: boolean; session?: ClientSession } = {}
) {
  const normalizedEmail = email.trim().toLowerCase();
  await validateEmailHasNoPendingCompanyInvitation(normalizedEmail);
  await validateEmailAvailable(normalizedEmail);
  const passwordHash = await hashUserPassword(normalizedEmail, name, password);
  const [user] = await User.create(
    [{
      companyIds: [],
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      emailVerified: options.emailVerified ?? false,
      provider: 'local',
    }],
    options.session ? { session: options.session } : undefined
  );
  return user;
}

export async function createInvitedUser(
  email: string,
  name: string,
  options: { session?: ClientSession } = {}
) {
  const normalizedEmail = email.trim().toLowerCase();
  await validateEmailHasNoPendingCompanyInvitation(normalizedEmail);
  await validateEmailAvailable(normalizedEmail);
  try {
    const [user] = await User.create(
      [{
        companyIds: [],
        name: name.trim(),
        email: normalizedEmail,
        passwordHash: null,
        emailVerified: false,
        provider: 'local',
      }],
      options.session ? { session: options.session } : undefined
    );
    return user;
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      throw new AppError(getServerTexts().AUTH_EMAIL_ALREADY_EXISTS, 409);
    }
    throw error;
  }
}

export async function createVerifiedInvitedUser(
  email: string,
  name: string,
  passwordHash: string,
  options: { session?: ClientSession } = {}
) {
  const normalizedEmail = email.trim().toLowerCase();
  await validateEmailAvailable(normalizedEmail);
  try {
    const [user] = await User.create(
      [{
        companyIds: [],
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        provider: 'local',
      }],
      options.session ? { session: options.session } : undefined
    );
    return user;
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      throw new AppError(getServerTexts().AUTH_EMAIL_ALREADY_EXISTS, 409);
    }
    throw error;
  }
}

export async function listManagedUsers(
  search?: string,
  page = 1,
  limit = MAX_PAGE_SIZE,
  status?: 'verified' | 'pending',
  companyUserScope?: { organizationId: string; organizationIds?: string[]; assignedUserIds: string[] },
  excludedUserIds?: string[]
) {
  const conditions: Record<string, unknown>[] = [];
  if (companyUserScope) {
    const orgIds = companyUserScope.organizationIds?.length
      ? companyUserScope.organizationIds
      : [companyUserScope.organizationId];
    conditions.push({
      $or: [
        { organizationId: orgIds.length === 1 ? orgIds[0] : { $in: orgIds } },
        ...(companyUserScope.assignedUserIds.length > 0
          ? [{ _id: { $in: companyUserScope.assignedUserIds } }]
          : []),
      ],
    });
  }
  if (excludedUserIds && excludedUserIds.length > 0) {
    conditions.push({ _id: { $nin: excludedUserIds } });
  }
  if (search) {
    conditions.push({
      $or: [
        { email: { $regex: escapeRegExp(search), $options: 'i' } },
        { name: { $regex: escapeRegExp(search), $options: 'i' } },
      ],
    });
  }
  if (status === 'verified') {
    conditions.push({ emailVerified: { $ne: false } });
  } else if (status === 'pending') {
    conditions.push({ emailVerified: false });
  }
  const filter =
    conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };

  const totalItems = await User.countDocuments(filter).exec();
  const safeLimit = Math.min(Math.max(1, Math.floor(limit)), MAX_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const data = await User.find(filter)
    .select('name email emailVerified')
    .sort({ email: 1 })
    .skip((safePage - 1) * safeLimit)
    .limit(safeLimit)
    .lean()
    .exec();

  return {
    data,
    pagination: {
      page: safePage,
      limit: safeLimit,
      totalItems,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    },
  };
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
