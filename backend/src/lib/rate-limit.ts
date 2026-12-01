/**
 * Tiny in-memory limiter for failed logins: `max` failures per key per window.
 * Good enough for one server process; swap for Redis if Postulo ever runs on several.
 */
export function createFailureLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return {
    /** Seconds to wait, or 0 if the key may try again. */
    blockedFor(key: string): number {
      const h = hits.get(key);
      if (!h || h.resetAt < Date.now()) return 0;
      return h.count >= max ? Math.ceil((h.resetAt - Date.now()) / 1000) : 0;
    },
    fail(key: string) {
      const h = hits.get(key);
      if (!h || h.resetAt < Date.now()) hits.set(key, { count: 1, resetAt: Date.now() + windowMs });
      else h.count++;
    },
    reset(key: string) {
      hits.delete(key);
    },
  };
}
