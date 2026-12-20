import type { ApiErrorBody } from './types';

// One fetch wrapper for the whole app: base URL, the bearer token, a silent refresh on
// 401, and every failure normalised into ApiRequestError so a component renders
// `error.message` instead of guessing at a response shape.

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '') + '/api/v1';

// The access token lives in memory only: it is never written to localStorage, so an XSS
// cannot lift a long-lived credential. A reload re-establishes the session through the
// httpOnly refresh cookie.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;
  readonly requestId?: string;

  constructor(message: string, options: { code: string; status: number; details?: unknown; requestId?: string }) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = options.code;
    this.status = options.status;
    this.details = options.details;
    this.requestId = options.requestId;
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

interface RequestOptions {
  method?: Method;
  body?: unknown;
  signal?: AbortSignal;
  // Set on the retry after a refresh so a rejected refresh cannot loop.
  isRetry?: boolean;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = 'Bearer ' + accessToken;

  return fetch(BASE_URL + path, {
    method: options.method ?? 'GET',
    headers,
    credentials: 'include',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });
}

let refreshInFlight: Promise<boolean> | null = null;

// Concurrent 401s share one refresh, so a page with four queries does not rotate the
// refresh token four times (which the server would read as token reuse).
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(BASE_URL + '/auth/refresh', {
          method: 'POST',
          credentials: 'include',
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          setAccessToken(null);
          return false;
        }
        const body = (await response.json()) as { accessToken?: string };
        if (!body.accessToken) {
          setAccessToken(null);
          return false;
        }
        setAccessToken(body.accessToken);
        return true;
      } catch {
        setAccessToken(null);
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function toError(response: Response): Promise<ApiRequestError> {
  const text = await response.text();
  let body: ApiErrorBody | null = null;
  if (text) {
    try {
      body = JSON.parse(text) as ApiErrorBody;
    } catch {
      body = null;
    }
  }
  const message = body?.error?.message ?? 'Request failed with status ' + response.status + '.';
  return new ApiRequestError(message, {
    code: body?.error?.code ?? 'HTTP_' + response.status,
    status: response.status,
    details: body?.error?.details,
    requestId: body?.error?.requestId,
  });
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(path, options);

  const isAuthCall = path.startsWith('/auth/login') || path.startsWith('/auth/refresh');
  if (response.status === 401 && !options.isRetry && !isAuthCall) {
    const refreshed = await refreshSession();
    if (refreshed) {
      response = await send(path, { ...options, isRetry: true });
    }
  }

  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => apiRequest<T>(path, { signal }),
  post: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
};

// A download cannot go through `apiRequest`: the response is a file, not JSON. The token
// comes from the same in-memory store, and the filename comes from the server's
// Content-Disposition so the client never invents one.
export async function downloadExport(types: string): Promise<void> {
  const search = new URLSearchParams();
  if (types) {
    search.set('format', 'csv');
    search.set('types', types);
  } else {
    search.set('format', 'json');
  }

  const response = await fetch(BASE_URL + '/export?' + search.toString(), {
    credentials: 'include',
    headers: accessToken ? { Authorization: 'Bearer ' + accessToken } : {},
  });

  if (!response.ok) throw await toError(response);

  const disposition = response.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : 'shrine-export';
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
