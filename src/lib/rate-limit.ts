export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Small fixed-window rate limiter, keyed by client IP. Enough to protect the
 * Gemini quota on a Cloud Run instance without an external store.
 */
export function createRateLimiter({ limit = 20, windowMs = 60_000, now = Date.now } = {}) {
  const hits = new Map<string, { start: number; count: number }>();

  return function check(key: string): RateLimitResult {
    const time = now();
    const entry = hits.get(key);

    if (!entry || time - entry.start >= windowMs) {
      hits.set(key, { start: time, count: 1 });
      if (hits.size > 10_000) {
        for (const [ip, value] of hits) if (time - value.start >= windowMs) hits.delete(ip);
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }

    entry.count += 1;
    if (entry.count > limit) {
      return { allowed: false, retryAfterSeconds: Math.ceil((entry.start + windowMs - time) / 1000) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  };
}

/** Best-effort client IP behind Cloud Run's proxy. */
export function clientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || 'unknown';
}
