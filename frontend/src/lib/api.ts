import type { AiProviderId, ApiErrorBody, ErrorCode } from '@/lib/contracts';

/** Every failed API call throws this, with the server's code and user-facing message. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
    public provider?: AiProviderId,
    public retryAfterSeconds?: number,
    public fields?: Record<string, string>,
    public details?: unknown,
  ) {
    super(message);
  }

  /** The user's AI key needs attention (missing, rejected, or limits reached). */
  get isKeyProblem() {
    return ['ai_no_key', 'ai_invalid_key', 'ai_rate_limited', 'ai_quota_exceeded'].includes(this.code);
  }
}

/** fetch wrapper for /api/*. Sends the session cookie, parses JSON, throws ApiError. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'same-origin',
      ...rest,
      headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...rest.headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, 'internal', 'Cannot reach the Postulo server. Is the backend running?');
  }
  const body = (await res.json().catch(() => null)) as (T & Partial<ApiErrorBody>) | null;
  if (!res.ok) {
    const e = body?.error;
    throw new ApiError(
      res.status,
      e?.code ?? 'internal',
      e?.message ?? `Request failed (${res.status})`,
      e?.provider,
      e?.retryAfterSeconds,
      (e?.details as { fields?: Record<string, string> } | undefined)?.fields,
      e?.details,
    );
  }
  return body as T;
}

/** POST that answers a file (e.g. the compiled PDF). Errors are JSON, like everywhere else. */
export async function apiBlob(path: string, json: unknown): Promise<{ blob: Blob; headers: Headers }> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(json),
    });
  } catch {
    throw new ApiError(0, 'internal', 'Cannot reach the Postulo server. Is the backend running?');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null;
    const e = body?.error;
    throw new ApiError(res.status, e?.code ?? 'internal', e?.message ?? `Request failed (${res.status})`, e?.provider, e?.retryAfterSeconds, undefined, e?.details);
  }
  return { blob: await res.blob(), headers: res.headers };
}
