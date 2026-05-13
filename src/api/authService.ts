import type {
  GetSessionResponse,
  GoogleAuthStartResponse,
  LocalLoginPayload,
  LoginResponse,
  LogoutResponse,
  RegisterPayload,
  RegisterResponse,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import {
  AUTH_GOOGLE_START_PATH,
  AUTH_LOGIN_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_REGISTER_PATH,
  AUTH_SESSION_PATH,
} from '@/config/api';

/**
 * Obtiene la sesión actual desde el servidor (silent refresh incluido).
 * Retorna null si no hay sesión activa.
 */
export async function getSession(): Promise<GetSessionResponse | null> {
  try {
    return await apiFetch<GetSessionResponse>(AUTH_SESSION_PATH);
  } catch {
    return null;
  }
}

/**
 * Inicia sesión con email y contraseña.
 * El servidor establece la cookie HttpOnly de sesión.
 */
export async function loginLocal(payload: LocalLoginPayload): Promise<LoginResponse> {
  return apiFetch<LoginResponse>(AUTH_LOGIN_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Obtiene la URL de redirección para iniciar el flujo OAuth de Google.
 * El navegador debe navegar a esa URL (no es un fetch normal).
 */
export async function startGoogleLogin(): Promise<void> {
  const { redirectUrl } = await apiFetch<GoogleAuthStartResponse>(AUTH_GOOGLE_START_PATH);
  window.location.href = redirectUrl;
}

/**
 * Registra una nueva cuenta con empresa y usuario propietario.
 * El servidor establece la cookie HttpOnly de sesión.
 */
export async function register(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiFetch<RegisterResponse>(AUTH_REGISTER_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Cierra sesión: el servidor limpia la cookie.
 */
export async function logout(): Promise<LogoutResponse> {
  return apiFetch<LogoutResponse>(AUTH_LOGOUT_PATH, {
    method: 'POST',
  });
}
