import express from 'express';
import {
  googleStart,
  googleCallback,
  loginLocal,
  register,
  verifyEmail,
  resendVerification,
  getSession,
  logout,
} from '../controllers/authController.js';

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
router.get('/google/callback', googleCallback);

router.post('/login', loginLocal);
router.get('/session', getSession);
router.post('/logout', logout);

router.post('/register', register);
router.post('/verify-email', verifyEmail);
router.post('/resend-verification', resendVerification);

export default router;
