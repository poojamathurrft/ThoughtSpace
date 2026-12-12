export class ApiError extends Error {
  constructor(public status: number, message: string, public fieldErrors?: { path: string; message: string }[]) { super(message); }
}
const base = (import.meta.env.VITE_API_URL ?? '') + '/api';

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(base + path, {
    method: init.method ?? 'GET', credentials: 'include',
    headers: { 'X-RFT-CSRF': '1', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, typeof data.message === 'string' ? data.message : 'Request failed', data.errors);
  return data as T;
}
