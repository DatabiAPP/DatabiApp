import express from 'express';
import {
  googleStart,
  googleCallback,
  loginLocal,
  register,
  verifyEmail,
  acceptInvitation,
  resendVerification,
  forgotPassword,
  resetPassword,
  getSession,
  logout,
} from '../controllers/authController.js';

import { validateRequest } from '../middlewares/validateRequest.js';
import { authSchemas } from '../schemas/auth.js';

const router = express.Router();

// Las rutas de autenticación nunca deben cachearse (ni por el navegador ni por proxies
// intermedios). Sin esto, Express genera un ETag automático para /session y el navegador
// puede devolver una respuesta 304 con el body cacheado de ANTES del login, mostrando una
// sesión desactualizada aunque la cookie ya sea válida.
router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

router.get('/google/start', googleStart);
router.get('/google/callback', validateRequest(authSchemas.googleCallback), googleCallback);

router.post('/login', validateRequest(authSchemas.login), loginLocal);
router.get('/session', getSession);
router.post('/logout', logout);

router.post('/register', validateRequest(authSchemas.register), register);
router.post('/verify-email', validateRequest(authSchemas.verifyEmail), verifyEmail);
router.post('/accept-invitation', validateRequest(authSchemas.acceptInvitation), acceptInvitation);
router.post('/resend-verification', validateRequest(authSchemas.resendVerification), resendVerification);
router.post('/forgot-password', validateRequest(authSchemas.forgotPassword), forgotPassword);
router.post('/reset-password', validateRequest(authSchemas.resetPassword), resetPassword);

export default router;
