// In-memory auth token store (never persisted to localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (memoryToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  let data: unknown = null;
  let parseFailed = false;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    parseFailed = true;
    data = { error: text };
  }

  if (!res.ok) {
    const record = data as Record<string, unknown> | null;
    const errMsg =
      record && typeof record === 'object' && record.error !== undefined && !parseFailed
        ? String(record.error)
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }

  if (parseFailed || contentType.includes('text/html')) {
    throw new Error('Unexpected non-JSON response from server.');
  }

  return data as T;
}

export function formatPKR(amount: number): string {
  return `PKR ${Math.round(amount).toLocaleString('en-PK')}`;
}
