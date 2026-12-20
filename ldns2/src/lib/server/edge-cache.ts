import type { RequestEvent } from '@sveltejs/kit';

declare const caches: { default: Cache } | undefined;

export function edgeCache() {
  return typeof caches !== 'undefined' ? caches.default : undefined;
}

/** Keep a cache write alive after sending the result without delaying the caller. */
export async function putCached(cache: Cache, key: string, response: Response) {
  const write = cache.put(key, response).catch(() => {});
  if (import.meta.env.DEV) return write;
  const { waitUntil } = await import('cloudflare:workers');
  waitUntil(write);
}

/** Sitemaps vary only by path. Skip the cache gracefully when it is unavailable. */
export async function serveCached(event: RequestEvent, generator: () => Promise<Response>) {
  const cache = edgeCache();
  if (!cache) return generator();

  const key = event.url.origin + event.url.pathname;
  const hit = await cache.match(key).catch(() => undefined);
  if (hit) return new Response(hit.body, hit);

  const fresh = await generator();
  if (fresh.ok) await putCached(cache, key, fresh.clone());
  return fresh;
}
