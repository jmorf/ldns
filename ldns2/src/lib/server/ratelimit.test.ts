import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { rateLimit, gcRateLimits } from './ratelimit';

describe('rateLimit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    gcRateLimits(Infinity);
  });
  afterEach(() => vi.useRealTimers());

  it('allows up to the limit then rejects', () => {
    const key = 'test:1.2.3.4';
    for (let i = 0; i < 30; i++) {
      expect(rateLimit(key)).toBe(true);
    }
    expect(rateLimit(key)).toBe(false);
    expect(rateLimit(key)).toBe(false);
  });

  it('resets after the 60s window', () => {
    const key = 'test:1.2.3.4';
    for (let i = 0; i < 30; i++) rateLimit(key);
    expect(rateLimit(key)).toBe(false);

    vi.advanceTimersByTime(61_000);
    expect(rateLimit(key)).toBe(true);
  });

  it('enforces per-key isolation', () => {
    for (let i = 0; i < 30; i++) rateLimit('a');
    expect(rateLimit('a')).toBe(false);
    expect(rateLimit('b')).toBe(true);
  });

  it('honors a custom limit', () => {
    const limit = { requestsPerMinute: 3 };
    expect(rateLimit('low', limit)).toBe(true);
    expect(rateLimit('low', limit)).toBe(true);
    expect(rateLimit('low', limit)).toBe(true);
    expect(rateLimit('low', limit)).toBe(false);
  });

  it('expires keys in creation order without resetting later windows', () => {
    const limit = { requestsPerMinute: 1 };
    expect(rateLimit('first', limit)).toBe(true);
    vi.advanceTimersByTime(10_000);
    expect(rateLimit('second', limit)).toBe(true);
    vi.advanceTimersByTime(50_000);
    expect(rateLimit('first', limit)).toBe(true);
    expect(rateLimit('second', limit)).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(rateLimit('second', limit)).toBe(true);
    expect(rateLimit('first', limit)).toBe(false);
  });

  it('bounds memory and preserves live counters until a window expires', () => {
    const limit = { requestsPerMinute: 1 };
    for (let i = 0; i < 50_000; i++) rateLimit('key:' + i, limit);
    expect(rateLimit('overflow', limit)).toBe(false);
    expect(rateLimit('key:0', limit)).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(rateLimit('overflow', limit)).toBe(true);
  });
});
