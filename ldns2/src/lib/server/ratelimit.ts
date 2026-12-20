/**
 * Per-IP, per-endpoint rate limit. Uses an in-memory map; under Cloudflare's
 * request routing the same client may hit different worker instances so this
 * is a per-instance cap.
 */

interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();
const WINDOW_MS = 60_000;
// Bound per-isolate memory without evicting live counters under load.
const MAX_WINDOWS = 50_000;

export interface Limit {
  requestsPerMinute: number;
}

export const DEFAULT_LIMIT: Limit = { requestsPerMinute: 30 };

/** Returns true if the request is allowed; false if rate-limited. */
export function rateLimit(key: string, limit: Limit = DEFAULT_LIMIT): boolean {
  const now = Date.now();
  const entry = windows.get(key);

  if (!entry || now >= entry.resetAt) {
    gcRateLimits(now);
    if (windows.size >= MAX_WINDOWS) return false;
    windows.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= limit.requestsPerMinute) return false;
  entry.count++;
  return true;
}

/** Fixed windows expire in insertion order. Stop at the first active entry. */
export function gcRateLimits(now = Date.now()): void {
  for (const [key, entry] of windows) {
    if (now < entry.resetAt) break;
    windows.delete(key);
  }
}
