import { z } from 'zod';
import { CompanyTypeEnum } from '@ikxvxn/databi-sharedtypes';
import { emailSchema, enumKeySchema, multilineTextSchema, textSchema } from './common.js';

// Aquí solo se valida la FORMA (tipos, longitudes). La política de contraseñas necesita el correo y el
// nombre del negocio y se aplica con `assertPasswordPolicy` (utils/passwordGuard.ts).
const passwordInput = z.string().min(1).max(1000);
// El token se comprueba por forma en el servicio; aquí solo se exige que sea un texto acotado.
const tokenInput = z.string().min(1).max(200);
const geoId = z.number().int().min(0).max(1_000_000);

export const authSchemas = {
  login: {
    body: z.object({ email: emailSchema, password: z.string().min(1).max(1024) }),
  },
  register: {
    body: z.object({
      businessName: textSchema(200),
      companyType: enumKeySchema(CompanyTypeEnum),
      phone: textSchema(30),
      idNumber: textSchema(30),
      economicActivity: multilineTextSchema(1000).default(''),
      provinceId: geoId,
      cantonId: geoId,
      districtId: geoId,
      email: emailSchema,
      password: passwordInput,
    }),
  },
  googleCallback: {
    query: z.object({ code: z.string().min(1).max(2048), state: z.string().max(256).optional() }),
  },
  verifyEmail: { body: z.object({ token: tokenInput }) },
  resendVerification: { body: z.object({ email: emailSchema }) },
  forgotPassword: { body: z.object({ email: emailSchema }) },
  resetPassword: { body: z.object({ token: tokenInput, password: passwordInput }) },
};