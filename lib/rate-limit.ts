interface RateLimiterOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
}

type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Fixed-window rate limiter that keeps its counts in this process's memory.
 * Counts are lost on restart and are not shared between instances, so a
 * serverless or multi-instance deployment needs a shared store instead.
 */
export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: RateLimiterOptions) {
  // A Map keeps insertion order, and every window has the same length,
  // so the first key is always the next one to expire.
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    consume(key: string): RateLimitResult {
      const now = Date.now();
      let current = windows.get(key);

      if (!current || current.resetAt <= now) {
        windows.delete(key);
        if (windows.size >= maxKeys) {
          windows.delete(windows.keys().next().value!);
        }
        current = { count: 0, resetAt: now + windowMs };
        windows.set(key, current);
      }

      if (current.count >= limit) {
        return { allowed: false, retryAfterSeconds: Math.ceil((current.resetAt - now) / 1000) };
      }

      current.count += 1;
      return { allowed: true };
    },

    reset(key: string) {
      windows.delete(key);
    },
  };
}

/**
 * Get the client IP from an X-Forwarded-For header. The last address is the one
 * added by the proxy in front of the app; earlier ones can be set by the client.
 */
export function getClientIp(forwardedFor: string | null | undefined): string {
  return forwardedFor?.split(',').pop()?.trim() || 'unknown';
}
