const API_BASE = '/api';

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const json = await res.json();
  if (
    !res.ok ||
    (typeof json === 'object' &&
      json !== null &&
      'success' in json &&
      (json as { success?: unknown }).success === false)
  ) {
    const message =
      typeof json === 'object' && json !== null && 'message' in json
        ? (json as { message?: unknown }).message
        : undefined;
    throw new Error(typeof message === 'string' ? message : 'API request failed');
  }
  return json as T;
}
