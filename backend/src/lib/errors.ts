import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError, type ZodType } from 'zod';
import { AiServiceError } from './ai-client';
import type { ApiErrorBody, ErrorCode } from '../contracts';

/** Throw this from a route for a clean, typed error response. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

/** Parse a body with a Zod schema; a failure becomes a 400 with per-field messages. */
export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  return schema.parse(body ?? {});
}

/**
 * Parse a PATCH body: only the fields actually sent are kept. Zod 4 applies `.default()` values even
 * through `.partial()`, so without this a PATCH of one field would reset others to their defaults
 * (e.g. an application's status back to "saved").
 */
export function parsePatch<T extends object>(schema: ZodType<T>, body: unknown): Partial<T> {
  const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const parsed = schema.parse(raw) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(parsed).filter(([k]) => k in raw)) as Partial<T>;
}

export function registerErrorHandler(app: FastifyInstance) {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    let status = 500;
    let body: ApiErrorBody;

    if (err instanceof HttpError) {
      status = err.status;
      body = { error: { code: err.code, message: err.message, details: err.details } };
    } else if (err instanceof ZodError) {
      status = 400;
      const fields: Record<string, string> = {};
      for (const issue of err.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
      body = {
        error: { code: 'validation', message: Object.values(fields)[0] ?? 'Invalid input', details: { fields } },
      };
    } else if (err instanceof AiServiceError) {
      // Status and message come from the ai-service; 401 is never used (reserved for "not logged in").
      status = err.status === 401 ? 502 : err.status;
      body = {
        error: {
          code: err.code,
          message: err.message,
          provider: err.provider,
          retryAfterSeconds: err.retryAfterSeconds,
        },
      };
      req.log.warn({ code: err.code, provider: err.provider }, 'AI call failed');
    } else if ('statusCode' in err && err.statusCode && err.statusCode < 500) {
      status = err.statusCode;
      body = { error: { code: 'validation', message: err.message } };
    } else {
      req.log.error(err);
      body = { error: { code: 'internal', message: 'Something went wrong on our side. Try again.' } };
    }
    reply.status(status).send(body);
  });

  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send({ error: { code: 'not_found', message: `No route ${req.method} ${req.url}` } });
  });
}
