import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRateLimiter, getClientIp } from '@/lib/rate-limit';

describe('createRateLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should block a key once its limit is used up', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 });

    expect(limiter.consume('a').allowed).toBe(true);
    expect(limiter.consume('a').allowed).toBe(true);
    expect(limiter.consume('a')).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it('should count each key separately', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    limiter.consume('a');

    expect(limiter.consume('b').allowed).toBe(true);
  });

  it('should allow a key again after the window passes', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    limiter.consume('a');
    vi.advanceTimersByTime(60_000);

    expect(limiter.consume('a').allowed).toBe(true);
  });

  it('should allow a key again after a reset', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    limiter.consume('a');
    limiter.reset('a');

    expect(limiter.consume('a').allowed).toBe(true);
  });

  it('should drop the oldest key when it is full', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    limiter.consume('a');
    limiter.consume('b');
    limiter.consume('c');

    expect(limiter.consume('c').allowed).toBe(false);
    expect(limiter.consume('b').allowed).toBe(false);
    expect(limiter.consume('a').allowed).toBe(true);
  });
});

describe('getClientIp', () => {
  it('should use the address added by the nearest proxy', () => {
    expect(getClientIp('1.1.1.1, 2.2.2.2')).toBe('2.2.2.2');
  });

  it('should fall back when there is no address', () => {
    expect(getClientIp(undefined)).toBe('unknown');
    expect(getClientIp('')).toBe('unknown');
  });
});
