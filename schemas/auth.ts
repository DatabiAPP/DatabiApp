import { z } from 'zod';
import { emailSchema, textSchema } from './common.js';

// Aquí solo se valida la FORMA (tipos, longitudes). La política de contraseñas necesita el correo y el
// nombre del negocio y se aplica con `assertPasswordPolicy` (utils/passwordGuard.ts).
const passwordInput = z.string().min(1).max(1000);
// El token se comprueba por forma en el servicio; aquí solo se exige que sea un texto acotado.
const tokenInput = z.string().min(1).max(200);

export const authSchemas = {
  login: {
    body: z.object({ email: emailSchema, password: z.string().min(1).max(1024) }),
  },
  register: {
    body: z.object({
      name: textSchema(200),
      email: emailSchema,
      password: passwordInput,
    }),
  },
  googleCallback: {
    query: z.object({ code: z.string().min(1).max(2048), state: z.string().max(256).optional() }),
  },
  verifyEmail: { body: z.object({ token: tokenInput }) },
  acceptInvitation: {
    body: z.object({ token: tokenInput, password: passwordInput }),
  },
  resendVerification: { body: z.object({ email: emailSchema }) },
  forgotPassword: { body: z.object({ email: emailSchema }) },
  resetPassword: { body: z.object({ token: tokenInput, password: passwordInput }) },
  changePassword: {
    body: z.object({
      currentPassword: z.string().min(1).max(1024),
      newPassword: passwordInput,
    }),
  },
  updateAccountName: {
    body: z.object({ name: textSchema(200) }),
  },
};