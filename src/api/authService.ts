import type {
  GetSessionResponse,
  GoogleAuthStartResponse,
  AccountOverviewResponse,
  ChangePasswordPayload,
  LocalLoginPayload,
  LoginResponse,
  LogoutResponse,
  RegisterPayload,
  RegisterResponse,
} from '@ikxvxn/databi-sharedtypes';
import { apiFetch } from './apiClient';
import {
  AUTH_GOOGLE_START_PATH,
  AUTH_ACCEPT_INVITATION_PATH,
  AUTH_LOGIN_PATH,
  AUTH_FORGOT_PASSWORD_PATH,
  AUTH_ACCOUNT_PATH,
  AUTH_CHANGE_PASSWORD_PATH,
  AUTH_LOGOUT_PATH,
  AUTH_REGISTER_PATH,
  AUTH_RESET_PASSWORD_PATH,
  AUTH_RESEND_VERIFICATION_PATH,
  AUTH_VERIFY_EMAIL_PATH,
  AUTH_SESSION_PATH,
} from '@/config/api';

/**
 * Obtiene la sesión actual desde el servidor (silent refresh incluido).
 * Retorna null si no hay sesión activa.
 */
export async function getSession(): Promise<GetSessionResponse | null> {
  return apiFetch<GetSessionResponse>(AUTH_SESSION_PATH);
}

export function getAccountOverview(signal?: AbortSignal) {
  return apiFetch<AccountOverviewResponse>(AUTH_ACCOUNT_PATH, { signal });
}

export function updateAccountName(name: string) {
  return apiFetch<AccountOverviewResponse>(AUTH_ACCOUNT_PATH, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function changePassword(payload: ChangePasswordPayload) {
  return apiFetch<{ ok: boolean }>(AUTH_CHANGE_PASSWORD_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Inicia sesión con email y contraseña.
 * El servidor establece la cookie HttpOnly de sesión en su dominio.
 * Adicionalmente se setea una cookie marker en el dominio del frontend
 * para que el middleware de Next.js pueda detectar la sesión activa.
 */
export async function loginLocal(payload: LocalLoginPayload): Promise<LoginResponse> {
  const result = await apiFetch<LoginResponse>(AUTH_LOGIN_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  // Setear cookie en dominio del frontend para el middleware
  await fetch('/api/auth/marker', { method: 'POST' });
  return result;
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
 * Registra una cuenta sin asignación a empresas.
 * No inicia sesión: el usuario debe confirmar su correo con el enlace que recibe.
 */
export async function register(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiFetch<RegisterResponse>(AUTH_REGISTER_PATH, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Confirma el correo con el token del enlace (un solo uso). No inicia sesión. */
export async function verifyEmail(token: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(AUTH_VERIFY_EMAIL_PATH, {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export async function acceptInvitation(
  token: string,
  password: string
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(AUTH_ACCEPT_INVITATION_PATH, {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}

/** Pide un enlace nuevo. La respuesta es la misma exista o no la cuenta. */
export async function resendVerification(email: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch<{ ok: boolean; message: string }>(AUTH_RESEND_VERIFICATION_PATH, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

/**
 * Cierra sesión: el servidor limpia la cookie.
 * También limpia la cookie marker del dominio del frontend.
 */
export async function logout(): Promise<LogoutResponse> {
  const result = await apiFetch<LogoutResponse>(AUTH_LOGOUT_PATH, {
    method: 'POST',
  });
  // Limpiar cookie del dominio del frontend
  await fetch('/api/auth/marker', { method: 'DELETE' });
  return result;
}

/** Pide el correo de recuperación. La respuesta es la misma exista o no la cuenta. */
export async function forgotPassword(email: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch<{ ok: boolean; message: string }>(AUTH_FORGOT_PASSWORD_PATH, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

/** Cambia la contraseña con el token del correo (un solo uso). No inicia sesión. */
export async function resetPassword(token: string, password: string): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(AUTH_RESET_PASSWORD_PATH, {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  });
}