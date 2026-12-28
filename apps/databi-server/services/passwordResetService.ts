import bcrypt from 'bcryptjs';
import { User, SALT_ROUNDS } from '../models/userModel.js';
import { getServerTexts } from '../i18n/index.js';
import { AppError } from '../utils/appError.js';
import {
  RESEND_COOLDOWN_MS,
  buildFrontendTokenUrl,
  generateVerificationToken,
  hashVerificationToken,
  isWellFormedToken,
} from '../utils/emailVerification.js';
import { passwordChangedEmail, passwordResetEmail } from '../utils/emailTemplates.js';
import { sendMail } from '../utils/mailer.js';
import { assertPasswordPolicy } from '../utils/passwordGuard.js';
import { recordUserActivity } from './userActivityLogService.js';

// Un enlace de restablecimiento da acceso a la cuenta: vive mucho menos que el de verificación.
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

/**
 * Genera un token nuevo (el anterior deja de servir) y envía el enlace. Devuelve false si se pidió
 * otro hace menos de RESEND_COOLDOWN_MS. La condición va en la propia actualización: dos peticiones
 * simultáneas no pueden emitir dos correos.
 */
export async function issuePasswordReset(userId: string, lang?: string): Promise<boolean> {
  const now = new Date();
  const { token, tokenHash } = generateVerificationToken();

  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      $or: [
        { 'passwordReset.sentAt': { $exists: false } },
        { 'passwordReset.sentAt': { $lte: new Date(now.getTime() - RESEND_COOLDOWN_MS) } },
      ],
    },
    {
      $set: {
        passwordReset: {
          tokenHash,
          expiresAt: new Date(now.getTime() + PASSWORD_RESET_TTL_MS),
          sentAt: now,
        },
      },
    },
    { new: true }
  );
  if (!user) return false;

  const message = passwordResetEmail({
    name: user.name,
    url: buildFrontendTokenUrl('/auth/reset-password', token),
    ttlMinutes: PASSWORD_RESET_TTL_MS / 60_000,
  }, lang);
  try {
    await sendMail({ to: user.email, ...message });
  } catch (error) {
    await User.updateOne(
      { _id: userId, 'passwordReset.tokenHash': tokenHash },
      { $unset: { 'passwordReset.sentAt': 1 } }
    );
    throw error;
  }
  return true;
}

/**
 * Inicia la recuperación. El llamador responde siempre lo mismo exista o no la cuenta: aquí no se
 * lanza nada por "cuenta inexistente" y los fallos de envío solo se registran. Las cuentas sin
 * contraseña (solo Google) no reciben enlace.
 */
export async function requestPasswordReset(email: string, lang?: string): Promise<void> {
  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    passwordHash: { $ne: null },
  }).select('_id');
  if (!user) return;
  try {
    await issuePasswordReset(String(user._id), lang);
  } catch (error) {
    console.error('[password-reset] No se pudo enviar el correo:', error);
  }
}

export async function changePassword(
  userId: string,
  currentPassword: unknown,
  newPassword: unknown,
  lang?: string
): Promise<void> {
  const t = getServerTexts(lang);
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(t.AUTH_SESSION_REQUIRED, 401);
  }
  if (!user.passwordHash) {
    throw new AppError(t.AUTH_PASSWORD_CHANGE_UNAVAILABLE, 400, {
      code: 'AUTH_PASSWORD_CHANGE_UNAVAILABLE',
    });
  }
  if (
    typeof currentPassword !== 'string' ||
    !(await bcrypt.compare(currentPassword, user.passwordHash))
  ) {
    throw new AppError(t.AUTH_CURRENT_PASSWORD_INCORRECT, 400, {
      code: 'AUTH_CURRENT_PASSWORD_INCORRECT',
    });
  }

  assertPasswordPolicy(newPassword, { email: user.email, names: [user.name] }, t);
  if (await bcrypt.compare(newPassword, user.passwordHash)) {
    throw new AppError(t.AUTH_PASSWORD_REUSED, 400, { code: 'AUTH_PASSWORD_REUSED' });
  }

  const now = new Date();
  const updated = await User.findOneAndUpdate(
    { _id: user._id, passwordHash: user.passwordHash },
    {
      $set: {
        passwordHash: await bcrypt.hash(newPassword, SALT_ROUNDS),
        passwordChangedAt: now,
        sessionsValidAfter: now,
        loginTries: 0,
      },
    }
  );
  if (!updated) {
    throw new AppError(t.AUTH_PASSWORD_CHANGE_CONFLICT, 409, {
      code: 'AUTH_PASSWORD_CHANGE_CONFLICT',
    });
  }

  await recordUserActivity({
    targetUserId: userId,
    actor: { type: 'user', id: userId },
    actionCode: 'auth.password.changed',
    resourceLabel: user.name || user.email,
  });

  try {
    await sendMail({ to: user.email, ...passwordChangedEmail({ name: user.name }, lang) });
  } catch (error) {
    console.error('[password-change] No se pudo enviar el aviso de cambio de contraseña:', error);
  }
}

/**
 * Cambia la contraseña con el token del correo. Orden deliberado:
 *  1. Se localiza la cuenta por el hash del token (sin consumirlo).
 *  2. Se valida la política con los datos de ESA cuenta: una contraseña débil no gasta el enlace.
 *  3. El token se consume de forma atómica junto con el cambio, así que solo uno gana si llegan dos.
 *  4. Se cierran todas las sesiones abiertas y se avisa por correo.
 */
export async function resetPassword(token: unknown, password: unknown, lang?: string): Promise<void> {
  const t = getServerTexts(lang);
  const invalid = (): never => {
    throw new AppError(t.AUTH_RESET_TOKEN_INVALID, 400, { code: 'AUTH_RESET_TOKEN_INVALID' });
  };
  if (!isWellFormedToken(token)) return invalid();

  const tokenHash = hashVerificationToken(token);
  const tokenFilter = { 'passwordReset.tokenHash': tokenHash, 'passwordReset.expiresAt': { $gt: new Date() } };

  const user = await User.findOne(tokenFilter);
  if (!user) return invalid();

  assertPasswordPolicy(password, { email: user.email, names: [user.name] }, t);
  if (user.passwordHash && (await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError(t.AUTH_PASSWORD_REUSED, 400, { code: 'AUTH_PASSWORD_REUSED' });
  }

  const now = new Date();
  const changes: Record<string, unknown> = {
    passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
    passwordChangedAt: now,
    sessionsValidAfter: now,
    loginTries: 0,
  };
  // Haber recibido este correo prueba que controla la bandeja de entrada.
  if (user.emailVerified === false) {
    changes.emailVerified = true;
    changes.emailVerifiedAt = now;
  }

  const updated = await User.findOneAndUpdate(
    { _id: user._id, ...tokenFilter },
    { $set: changes, $unset: { passwordReset: 1, ...(user.emailVerified === false ? { emailVerification: 1 } : {}) } }
  );
  if (!updated) return invalid();

  await recordUserActivity({
    targetUserId: String(user._id),
    actionCode: 'auth.password.reset',
    resourceLabel: user.name || user.email,
  });

  try {
    await sendMail({ to: user.email, ...passwordChangedEmail({ name: user.name }, lang) });
  } catch (error) {
    console.error('[password-reset] No se pudo enviar el aviso de cambio de contraseña:', error);
  }
}
