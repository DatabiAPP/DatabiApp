
/**
 * Contratos compartidos de autenticación.
 * Usados tanto por el servidor (Express) como por el cliente (Next.js).
 * NO duplicar estos tipos en ninguno de los dos proyectos.
 */

// ─── Proveedor de autenticación ─────────────────────────────────────────────

export enum AuthProviderEnum {
  google = 'google',
  local = 'local',
}

export type AuthProvider = keyof typeof AuthProviderEnum;

// ─── Usuario autenticado ─────────────────────────────────────────────────────

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  companyIds: string[];
  provider: AuthProvider;
}

// ─── Sesión ──────────────────────────────────────────────────────────────────

export type SessionStatus = 'authenticated' | 'unauthenticated';

export interface AuthSession {
  user: AuthenticatedUser;
  expiresAt: string; // ISO date string
  provider: AuthProvider;
}

// ─── Respuestas de endpoints ─────────────────────────────────────────────────

export interface GetSessionResponse {
  authenticated: boolean;
  session: AuthSession | null;
  authzRevision?: string;
}

export interface LogoutResponse {
  ok: boolean;
}

export interface GoogleAuthStartResponse {
  redirectUrl: string;
}

// ─── Login local ─────────────────────────────────────────────────────────────

export interface LocalLoginPayload {
  email: string;
  password: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface LoginResponse {
  ok: boolean;
  session: AuthSession;
}

// ─── Registro de dueño ───────────────────────────────────────────────────────────────────

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  ok: true;
  verificationRequired: true;
  email: string;
}
