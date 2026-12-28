import { recordCompanyLogWithLowLatency, runWithCompanyLogs } from './logService.js';
import { recordUserActivity } from './userActivityLogService.js';
import { User } from '../models/userModel.js';
import { PendingCompanyInvitation } from '../models/pendingCompanyInvitationModel.js';
import { getServerTexts } from '../i18n/index.js';
import { AppError } from '../utils/appError.js';
import { assertOrThrow } from '../utils/errorHandlerUtils.js';
import * as userService from './userService.js';
import * as authorizationService from './authorizationService.js';
import {
  RESEND_COOLDOWN_MS,
  VERIFICATION_TTL_MS,
  buildInvitationUrl,
  buildVerificationUrl,
  generateVerificationToken,
  hashVerificationToken,
  isWellFormedToken,
} from '../utils/emailVerification.js';
import { accountInvitationEmail, verificationEmail } from '../utils/emailTemplates.js';
import {
  checkEmailDomainMailSupport,
  type EmailDomainCheckResult,
} from '../utils/emailDomainValidation.js';
import { sendMail } from '../utils/mailer.js';

const AUTH_CODE_TOKEN_INVALID = 'AUTH_VERIFICATION_TOKEN_INVALID';

export async function issueCompanyUserInvitation(
  input: {
    actorId: string;
    companyId: string;
    email: string;
    name: string;
    roleKey: string;
    lang?: string;
  },
  validateDomain: (
    email: string,
    lang?: string
  ) => Promise<EmailDomainCheckResult> = checkEmailDomainMailSupport
): Promise<{ email: string; expiresAt: string }> {
  const t = getServerTexts(input.lang);
  const email = input.email.trim().toLowerCase();
  await authorizationService.assertCanCreateCompanyUserInvitation(
    input.actorId,
    input.companyId,
    input.roleKey,
    input.lang
  );
  await userService.validateEmailAvailable(email);
  await validateDomain(email, input.lang);

  const now = new Date();
  await PendingCompanyInvitation.deleteMany({ email, expiresAt: { $lte: now } }).exec();
  const existing = await PendingCompanyInvitation.exists({
    email,
    expiresAt: { $gt: now },
  });
  assertOrThrow(!existing, 409, t.AUTH_COMPANY_INVITATION_PENDING);

  const { token, tokenHash } = generateVerificationToken();
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MS);
  let invitationId = '';
  try {
    const invitation = await PendingCompanyInvitation.create({
      tokenHash,
      email,
      name: input.name.trim(),
      companyId: input.companyId,
      requestedBy: input.actorId,
      roleKey: input.roleKey,
      expiresAt,
    });
    invitationId = String(invitation._id);
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      assertOrThrow(false, 409, t.AUTH_COMPANY_INVITATION_PENDING);
    }
    throw error;
  }

  try {
    const message = accountInvitationEmail({
      name: input.name,
      url: buildInvitationUrl(token),
      ttlHours: VERIFICATION_TTL_MS / 3_600_000,
    }, input.lang);
    await sendMail({ to: email, ...message });
  } catch (error: unknown) {
    try {
      await PendingCompanyInvitation.deleteOne({
        _id: invitationId,
        tokenHash,
      }).exec();
    } catch (cleanupError: unknown) {
      console.error('[company-invitation] No se pudo limpiar una invitación sin enviar:', cleanupError);
    }
    throw error;
  }

  recordCompanyLogWithLowLatency({
    companyId: input.companyId,
    category: 'users',
    actionCode: 'managed_user.invited',
    result: 'success',
    actor: { type: 'user', id: input.actorId },
    entity: { type: 'managed_user', id: invitationId, label: input.name },
  });

  return { email, expiresAt: expiresAt.toISOString() };
}

/**
 * Genera un token nuevo y lo envía. Devuelve false si se pidió otro hace menos de
 * RESEND_COOLDOWN_MS (o si la cuenta ya no está pendiente). La condición va en la propia
 * actualización: dos peticiones simultáneas no pueden emitir dos correos.
 */
export async function issueVerificationEmail(userId: string, lang?: string): Promise<boolean> {
  const now = new Date();
  const { token, tokenHash } = generateVerificationToken();

  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      emailVerified: false,
      $or: [
        { 'emailVerification.sentAt': { $exists: false } },
        { 'emailVerification.sentAt': { $lte: new Date(now.getTime() - RESEND_COOLDOWN_MS) } },
      ],
    },
    {
      $set: {
        emailVerification: {
          tokenHash,
          expiresAt: new Date(now.getTime() + VERIFICATION_TTL_MS),
          sentAt: now,
        },
      },
    },
    { new: true }
  );
  if (!user) return false;

  const invitation = !user.passwordHash;
  const message = invitation
    ? accountInvitationEmail({
        name: user.name,
        url: buildInvitationUrl(token),
        ttlHours: VERIFICATION_TTL_MS / 3_600_000,
      }, lang)
    : verificationEmail({
        name: user.name,
        url: buildVerificationUrl(token),
        ttlHours: VERIFICATION_TTL_MS / 3_600_000,
        }, lang);
  try {
    await sendMail({ to: user.email, ...message });
  } catch (error) {
    // Si el correo no salió, no hay que hacer esperar al usuario el cooldown para reintentar.
    await User.updateOne(
      { _id: userId, 'emailVerification.tokenHash': tokenHash },
      { $unset: { 'emailVerification.sentAt': 1 } }
    );
    throw error;
  }
  return true;
}

/** Consume el token (un solo uso, atómico) y marca el correo como verificado. */
export async function verifyEmailToken(token: unknown, lang?: string): Promise<void> {
  const t = getServerTexts(lang);
  const invalid = () => {
    throw new AppError(t.AUTH_VERIFICATION_TOKEN_INVALID, 400, { code: AUTH_CODE_TOKEN_INVALID });
  };
  if (!isWellFormedToken(token)) return invalid();

  const now = new Date();
  const user = await User.findOneAndUpdate(
    {
      'emailVerification.tokenHash': hashVerificationToken(token),
      'emailVerification.expiresAt': { $gt: now },
      emailVerified: false,
      passwordHash: { $type: 'string' },
    },
    { $set: { emailVerified: true, emailVerifiedAt: now }, $unset: { emailVerification: 1 } }
  );
  if (!user) return invalid();
  await recordUserActivity({
    targetUserId: String(user._id),
    actor: { type: 'user', id: String(user._id) },
    actionCode: 'managed_user.email.verified',
    resourceLabel: user.name || user.email,
  });
}

/** Consume una invitación y crea la contraseña antes de activar la cuenta. */
export async function acceptAccountInvitation(
  token: unknown,
  password: unknown,
  lang?: string
): Promise<void> {
  const t = getServerTexts(lang);
  const invalid = (): never => {
    throw new AppError(t.AUTH_INVITATION_TOKEN_INVALID, 400, {
      code: 'AUTH_INVITATION_TOKEN_INVALID',
    });
  };
  if (!isWellFormedToken(token)) return invalid();

  const now = new Date();
  const tokenHash = hashVerificationToken(token);
  const companyInvitation = await PendingCompanyInvitation.findOne({
    tokenHash,
    expiresAt: { $gt: now },
  })
    .lean()
    .exec();
  if (companyInvitation) {
    const passwordHash = await userService.hashUserPassword(
      companyInvitation.email,
      companyInvitation.name,
      password,
      lang
    );
    await runWithCompanyLogs(async (session, addEvent) => {
      const consumed = await PendingCompanyInvitation.findOneAndDelete({
        _id: companyInvitation._id,
        tokenHash,
        expiresAt: { $gt: new Date() },
      })
        .session(session)
        .lean()
        .exec();
      if (!consumed) return invalid();
      const createdUser = await authorizationService.createVerifiedCompanyUser(
        String(companyInvitation.requestedBy),
        String(companyInvitation.companyId),
        companyInvitation.email,
        companyInvitation.name,
        companyInvitation.roleKey,
        passwordHash,
        session,
        addEvent,
        lang
      );
      addEvent({
        companyId: String(companyInvitation.companyId),
        category: 'users',
        actionCode: 'managed_user.invitation.accepted',
        result: 'success',
        actor: { type: 'user', id: String(createdUser._id) },
        entity: { type: 'managed_user', id: String(createdUser._id), label: createdUser.name },
      });
    });
    return;
  }

  const filter = {
    'emailVerification.tokenHash': tokenHash,
    'emailVerification.expiresAt': { $gt: now },
    emailVerified: false,
    passwordHash: null,
    provider: 'local',
  };
  const invitee = await User.findOne(filter).select('email name').lean().exec();
  if (!invitee) return invalid();

  const passwordHash = await userService.hashUserPassword(
    invitee.email,
    invitee.name,
    password,
    lang
  );
  const updated = await User.findOneAndUpdate(
    filter,
    {
      $set: {
        passwordHash,
        emailVerified: true,
        emailVerifiedAt: now,
        passwordChangedAt: now,
        loginTries: 0,
      },
      $unset: { emailVerification: 1 },
    },
    { new: false }
  ).select('_id').lean().exec();
  if (!updated) return invalid();
}

/**
 * Reenvía el enlace. El llamador responde siempre lo mismo exista o no la cuenta, para no revelar
 * qué correos están registrados; por eso aquí los fallos de envío solo se registran.
 */
export async function resendVerificationEmail(email: string, lang?: string): Promise<void> {
  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    provider: 'local',
    emailVerified: false,
  }).select('_id');
  if (!user) return;
  try {
    await issueVerificationEmail(String(user._id), lang);
  } catch (error) {
    console.error('[email-verification] No se pudo reenviar el correo:', error);
  }
}
