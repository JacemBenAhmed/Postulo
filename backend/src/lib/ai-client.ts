import type { AiProviderId, ErrorCode, KeyStatus } from '../contracts';
import { config } from '../config';

/** What an ai-service call learned about a key; the backend stores it as the key's status. */
export interface KeyEvent {
  provider: AiProviderId;
  status: KeyStatus;
  message: string | null;
}

/** An error answered by the ai-service (or the service being down). Rendered as-is to the user. */
export class AiServiceError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
    public provider?: AiProviderId,
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}

interface AiErrorBody {
  error?: { code?: ErrorCode; message?: string; provider?: AiProviderId; retryAfterSeconds?: number };
  keyEvents?: KeyEvent[];
}

/**
 * POST to the ai-service with the internal token. `onKeyEvents` runs on success AND on failure,
 * so key statuses are stored either way.
 */
export async function callAi<T>(
  path: string,
  body: unknown,
  opts: { onKeyEvents?: (events: KeyEvent[]) => void; signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<T> {
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 180_000);
  let res: Response;
  try {
    res = await fetch(`${config.aiServiceUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Token': config.internalToken },
      body: JSON.stringify(body),
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'TimeoutError') {
      throw new AiServiceError(504, 'ai_provider_error', 'The AI took too long to answer. Try again.');
    }
    throw new AiServiceError(
      503,
      'ai_service_down',
      'The AI service is not running. Start it (see ai-service/README.md), then try again.',
    );
  }
  const data = (await res.json().catch(() => ({}))) as T & AiErrorBody;
  if (data.keyEvents?.length) opts.onKeyEvents?.(data.keyEvents);
  if (!res.ok) {
    const e = data.error ?? {};
    throw new AiServiceError(
      res.status === 401 ? 503 : res.status, // a token mismatch is a server setup problem, not "logged out"
      e.code ?? 'ai_provider_error',
      res.status === 401 ? 'The backend and the AI service use different tokens. Set the same AI_SERVICE_TOKEN in backend/.env and ai-service/.env.' : (e.message ?? `AI service error (${res.status})`),
      e.provider,
      e.retryAfterSeconds,
    );
  }
  return data;
}
