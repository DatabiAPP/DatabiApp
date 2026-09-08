const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const LANG = process.env.NEXT_PUBLIC_DEFAULT_LANG || 'es';

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    cache: 'no-store',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': LANG,
      ...options?.headers,
    },
    ...options,
  });
  if (!res.ok) {
    let message: string;
    try {
      const body = await res.json();
      message = body?.error ?? body?.message ?? `${res.status}: ${res.statusText}`;
    } catch {
      message = `${res.status}: ${res.statusText}`;
    }
    throw new Error(message);
  }
  return res.json();
}
