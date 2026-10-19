/** Browser-side client for the BFF at /api. Errors follow the services' problem+json format. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly errors?: unknown[],
    readonly correlationId?: string,
  ) {
    super(message);
  }
}

export type QueryValue = string | number | boolean | null | undefined | string[];

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, QueryValue>;
  body?: unknown;
  /** Don't send the user to /login on 401 (used by the auth pages themselves). */
  noRedirect?: boolean;
}

export function buildQuery(query: Record<string, QueryValue> = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

async function send(path: string, opts: RequestOptions) {
  return fetch(`/api${path}${buildQuery(opts.query)}`, {
    method: opts.method ?? 'GET',
    headers: opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
  });
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  let res = await send(path, opts);
  // Another request may have just rotated the refresh token; its new cookies are set by now.
  if (res.status === 401 && !opts.noRedirect) res = await send(path, opts);

  if (res.status === 401 && !opts.noRedirect && typeof window !== 'undefined') {
    const next = window.location.pathname + window.location.search;
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops cached data from the old session
    window.location.assign(`/login?next=${encodeURIComponent(next)}`);
  }
  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) {
    const p = (data ?? {}) as {
      detail?: unknown;
      title?: string;
      code?: string;
      errors?: unknown[];
      correlationId?: string;
    };
    const message = typeof p.detail === 'string' ? p.detail : (p.title ?? `Request failed (${res.status})`);
    throw new ApiError(res.status, message, p.code, p.errors, p.correlationId);
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { detail: text };
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.errors?.length) {
      const details = err.errors.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('; ');
      return `${err.message}: ${details}`;
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}
