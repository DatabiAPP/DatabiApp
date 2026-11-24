import { User } from '../models/userModel.js';
import { getServerTexts } from '../i18n/index.js';
import * as userService from './userService.js';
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
import { sendMail } from '../utils/mailer.js';

const AUTH_CODE_TOKEN_INVALID = 'AUTH_VERIFICATION_TOKEN_INVALID';

/**
 * Genera un token nuevo y lo envía. Devuelve false si se pidió otro hace menos de
 * RESEND_COOLDOWN_MS (o si la cuenta ya no está pendiente). La condición va en la propia
 * actualización: dos peticiones simultáneas no pueden emitir dos correos.
 */
export async function issueVerificationEmail(userId: string): Promise<boolean> {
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
      })
    : verificationEmail({
        name: user.name,
        url: buildVerificationUrl(token),
        ttlHours: VERIFICATION_TTL_MS / 3_600_000,
      });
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
    throw { status: 400, message: t.AUTH_VERIFICATION_TOKEN_INVALID, code: AUTH_CODE_TOKEN_INVALID };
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
  if (!user) invalid();
}

/** Consume una invitación y crea la contraseña antes de activar la cuenta. */
export async function acceptAccountInvitation(
  token: unknown,
  password: unknown,
  lang?: string
): Promise<void> {
  const t = getServerTexts(lang);
  const invalid = (): never => {
    throw {
      status: 400,
      message: t.AUTH_INVITATION_TOKEN_INVALID,
      code: 'AUTH_INVITATION_TOKEN_INVALID',
    };
  };
  if (!isWellFormedToken(token)) return invalid();

  const now = new Date();
  const tokenHash = hashVerificationToken(token);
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
export async function resendVerificationEmail(email: string): Promise<void> {
  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    provider: 'local',
    emailVerified: false,
  }).select('_id');
  if (!user) return;
  try {
    await issueVerificationEmail(String(user._id));
  } catch (error) {
    console.error('[email-verification] No se pudo reenviar el correo:', error);
  }
}