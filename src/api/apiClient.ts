import type { ReportErrorResponse } from '@ikxvxn/databi-sharedtypes';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const LANG = process.env.NEXT_PUBLIC_DEFAULT_LANG || 'es';
const API_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: ReportErrorResponse['code']
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      cache: 'no-store',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': LANG,
        ...options.headers,
      },
      signal: controller.signal,
    });
  } finally {
    window.clearTimeout(timeoutId);
  }
  if (!res.ok) {
    let message: string;
    let code: ReportErrorResponse['code'] | undefined;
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
  return res.json();
}
