/**
 * Shared /api/* GET wrapper. Check origin and rate limit even on cache hits.
 * Cache only complete successes, without any request-specific CORS headers.
 */
import { error, type RequestEvent } from '@sveltejs/kit';
import { isAllowedOrigin, corsHeaders } from './cors';
import { rateLimit, type Limit } from './ratelimit';
import { edgeCache, putCached } from './edge-cache';

export interface HandlerOptions<TPayload> {
  /** Endpoint label used in the rate-limit key. */
  endpoint: string;
  /** Optional per-endpoint rate limit (defaults to 30/min). */
  limit?: Limit;
  /** Successful lookup lifetime in the browser, in seconds. */
  browserMaxAge?: number;
  /** Skip the cache for partial results. */
  cacheIf?: (result: TPayload) => boolean;
  /** Parameters affecting the response, in canonical order. */
  cacheParams?: string[];
  run(event: RequestEvent): Promise<TPayload>;
}

const EDGE_HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=86400' };

function buildCacheKey(url: URL, params: string[]): string {
  // Isolate the sanitized results from legacy entries keyed by the raw URL.
  const key = new URL('/_cache/v2' + url.pathname, url.origin);
  for (const param of params) {
    const value = url.searchParams.get(param);
    if (value !== null) key.searchParams.set(param, value);
  }
  return key.href;
}

export function createHandler<T>(opts: HandlerOptions<T>) {
  const params = opts.cacheParams ?? ['domain'];
  // Keep origin-specific headers in the browser, outside the shared edge entry.
  const browserCache = `private, max-age=${opts.browserMaxAge ?? 300}`;
  return {
    GET: async (event: RequestEvent) => {
      const origin = event.request.headers.get('origin');
      if (!isAllowedOrigin(origin)) throw error(403, 'Origin not allowed');

      const ip = event.getClientAddress();
      if (!rateLimit(`${opts.endpoint}:${ip}`, opts.limit)) {
        throw error(429, 'Too many requests. Please try again in a minute.');
      }

      const cache = edgeCache();
      const key = cache && buildCacheKey(event.url, params);
      // A forced retry bypasses the read and can still refresh the shared key.
      if (cache && key && !event.url.searchParams.has('_')) {
        const hit = await cache.match(key).catch(() => undefined);
        if (hit) {
          const headers = new Headers(hit.headers);
          headers.set('Cache-Control', browserCache);
          for (const [k, v] of Object.entries(corsHeaders(origin))) headers.set(k, v);
          return new Response(hit.body, { status: hit.status, headers });
        }
      }

      const data = await opts.run(event);
      const success = (data as { ok?: boolean })?.ok !== false &&
        !event.request.signal.aborted && (opts.cacheIf?.(data) ?? true);
      const body = JSON.stringify(data);
      const observed = { 'X-LDNS-Observed-At': new Date().toISOString() };
      const headers = {
        ...observed,
        'Content-Type': 'application/json',
        'Cache-Control': success ? browserCache : 'no-store'
      };
      if (cache && key && success) {
        await putCached(cache, key, new Response(body, { headers: { ...EDGE_HEADERS, ...observed } }));
      }
      return new Response(body, { headers: { ...headers, ...corsHeaders(origin) } });
    },
    OPTIONS: async (event: RequestEvent) => {
      const origin = event.request.headers.get('origin');
      if (!isAllowedOrigin(origin)) throw error(403, 'Origin not allowed');
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
  };
}
