import express from 'express';
import {
  googleStart,
  googleCallback,
  loginLocal,
  register,
  getSession,
  logout,
} from '../controllers/authController.ts';

const router = express.Router();

router.get('/google/start', googleStart);
router.get('/google/callback', googleCallback);

router.post('/login', loginLocal);
router.get('/session', getSession);
router.post('/logout', logout);

router.post('/register', register);

export default router;
