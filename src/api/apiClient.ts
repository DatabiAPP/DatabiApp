const API_URL = process.env.NEXT_PUBLIC_API_URL;
const LANG = process.env.NEXT_PUBLIC_DEFAULT_LANG || 'es';

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Accept-Language': LANG,
      ...options?.headers,
    },
    ...options,
  });
  if (!res.ok) throw new Error(`Error ${res.status}: ${res.statusText}`);
  return res.json();
}
