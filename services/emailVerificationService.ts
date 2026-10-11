import { User } from '../models/userModel.js';
import { getServerTexts } from '../i18n/index.js';
import {
  RESEND_COOLDOWN_MS,
  VERIFICATION_TTL_MS,
  buildVerificationUrl,
  generateVerificationToken,
  hashVerificationToken,
  isWellFormedToken,
} from '../utils/emailVerification.js';
import { verificationEmail } from '../utils/emailTemplates.js';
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

  const message = verificationEmail({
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
    },
    { $set: { emailVerified: true, emailVerifiedAt: now }, $unset: { emailVerification: 1 } }
  );
  if (!user) invalid();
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