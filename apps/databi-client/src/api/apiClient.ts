import type { ReportErrorResponse } from '@ikxvxn/databi-sharedtypes';
import { API_BASE_URL, AUTH_PATH } from '@/config/api';
import { currentLang, getLocaleTexts } from '@/i18n';
import {
  ACTIVE_COMPANY_HEADER,
  AUTHZ_REVISION_HEADER,
  getActiveCompanyHeaderValue,
  notifyAuthzForbidden,
  notifyAuthzRevisionHeader,
} from './authzObserver';
import {
  REPORT_DATA_REVISION_HEADER,
  notifyReportDataRevisionHeader,
} from './reportDataObserver';

const DEFAULT_API_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: ReportErrorResponse['code'] | (string & {})
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let redirectingToLogin = false;

// Una sesión que el backend ya no acepta (expiró, se revocó o es una cookie anterior a la firma)
// devuelve 401. Se limpia el marcador del frontend —si no, el middleware seguiría dejando
// entrar y se vería una app llena de errores— y se vuelve a /login. Las rutas /auth/* quedan
// fuera: allí un 401 es una respuesta normal (p. ej. credenciales incorrectas).
function handleUnauthorized(status: number, endpoint: string): void {
  if (status !== 401 || redirectingToLogin || endpoint.startsWith(AUTH_PATH)) return;
  if (typeof window === 'undefined' || window.location.pathname === '/login') return;
  redirectingToLogin = true;
  void fetch('/api/auth/marker', { method: 'DELETE' }).finally(() => {
    window.location.assign('/login');
  });
}

function buildRequestHeaders(endpoint: string, customHeaders?: HeadersInit): Headers {
  const headers = new Headers(customHeaders);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (!headers.has('Accept-Language')) headers.set('Accept-Language', currentLang);
  if (!endpoint.startsWith(AUTH_PATH) && !headers.has(ACTIVE_COMPANY_HEADER)) {
    const activeCompanyId = getActiveCompanyHeaderValue();
    if (activeCompanyId) headers.set(ACTIVE_COMPANY_HEADER, activeCompanyId);
  }
  return headers;
}

function observeResponseMetadata(res: Response, endpoint: string): void {
  notifyAuthzRevisionHeader(res.headers?.get?.(AUTHZ_REVISION_HEADER) ?? null);
  notifyReportDataRevisionHeader(res.headers?.get?.(REPORT_DATA_REVISION_HEADER) ?? null);
  if (res.status === 403 && !endpoint.startsWith(AUTH_PATH)) {
    notifyAuthzForbidden();
  }
}

export interface ApiFetchOptions extends RequestInit {
  /** Tiempo máximo de espera antes de abortar la solicitud (ms). Default: 15s. */
  timeoutMs?: number;
}

export async function apiFetch<T>(endpoint: string, options: ApiFetchOptions = {}): Promise<T> {
  const { timeoutMs = DEFAULT_API_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort('timeout');
  }, timeoutMs);

  const abortFromExternal = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else
      externalSignal.addEventListener('abort', abortFromExternal, {
        once: true,
      });
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      cache: 'no-store',
      credentials: 'include',
      headers: buildRequestHeaders(endpoint, fetchOptions.headers),
      signal: controller.signal,
    });
  } catch (error: unknown) {
    // La operación puede haber seguido corriendo en el backend aunque el
    // cliente haya dejado de esperarla; se lo hacemos explícito al usuario
    // en vez de mostrar el mensaje críptico por defecto del navegador.
    if (timedOut) {
      throw new ApiError(
        'La solicitud tardó demasiado en responder. Es posible que la operación se haya completado en el servidor; verifica antes de reintentar.',
        408
      );
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', abortFromExternal);
  }
  observeResponseMetadata(res, endpoint);
  if (!res.ok) {
    handleUnauthorized(res.status, endpoint);
    let message: string;
    let code: ReportErrorResponse['code'] | (string & {}) | undefined;
    try {
      const body = (await res.json()) as Partial<ReportErrorResponse> & {
        message?: string;
      };
      message = body?.error ?? body?.message ?? `${res.status}: ${res.statusText}`;
      code = body?.code;
    } catch {
      message = `${res.status}: ${res.statusText}`;
    }
    throw new ApiError(message, res.status, code);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export async function apiFetchBlob(
  endpoint: string,
  options: ApiFetchOptions = {}
): Promise<Blob> {
  const { timeoutMs = DEFAULT_API_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = window.setTimeout(() => {
    timedOut = true;
    controller.abort('timeout');
  }, timeoutMs);
  const abortFromExternal = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort(externalSignal.reason);
    else
      externalSignal.addEventListener('abort', abortFromExternal, {
        once: true,
      });
  }
  try {
    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      cache: 'no-store',
      credentials: 'include',
      headers: buildRequestHeaders(endpoint, fetchOptions.headers),
      signal: controller.signal,
    });
    observeResponseMetadata(res, endpoint);
    if (!res.ok) {
      handleUnauthorized(res.status, endpoint);
      let message = `${res.status}: ${res.statusText}`;
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        message = body.error ?? body.message ?? message;
      } catch {
        // Preserve the HTTP status when the response is not JSON.
      }
      throw new ApiError(message, res.status);
    }
    return await res.blob();
  } catch (error: unknown) {
    if (timedOut) throw new ApiError(getLocaleTexts().common.errors.requestTimeout, 408);
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', abortFromExternal);
  }
}
