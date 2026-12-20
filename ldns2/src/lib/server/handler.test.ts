import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RequestEvent } from '@sveltejs/kit';
import { createHandler } from './handler';

function event(query: string, origin = 'https://ldns.com', signal?: AbortSignal) {
  const url = new URL('https://ldns.com/api/example?' + query);
  return {
    url,
    request: new Request(url, { headers: { origin }, signal }),
    getClientAddress: () => '203.0.113.40'
  } as RequestEvent;
}

function mockCache() {
  const entries = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (key: string) => entries.get(key)?.clone()),
    put: vi.fn(async (key: string, response: Response) => { entries.set(key, response); })
  };
  vi.stubGlobal('caches', { default: cache });
  return cache;
}

afterEach(() => vi.unstubAllGlobals());

describe('API cache', () => {
  it('serializes once, shares only the response data and validates every origin', async () => {
    const cache = mockCache();
    const toJSON = vi.fn(() => ({ ok: true }));
    const run = vi.fn(async () => ({ toJSON }));
    const { GET } = createHandler({ endpoint: 'example', run });
    const fresh = await GET(event('domain=example.com&extra=1'));
    expect(toJSON).toHaveBeenCalledTimes(1);
    expect(fresh.headers.get('Cache-Control')).toBe('private, max-age=300');
    expect(cache.put.mock.calls[0][1].headers.get('Cache-Control')).toBe('public, max-age=86400');
    expect(cache.put.mock.calls[0][1].headers.has('Access-Control-Allow-Origin')).toBe(false);

    const origin = 'https://www.ldns.com';
    const hit = await GET(event('domain=example.com', origin));
    const observedAt = fresh.headers.get('X-LDNS-Observed-At');
    expect(observedAt).toBeTruthy();
    expect(hit.headers.get('X-LDNS-Observed-At')).toBe(observedAt);
    expect(await hit.json()).toEqual(await fresh.json());
    expect(hit.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    expect(hit.headers.get('Vary')).toBe('Origin');
    expect(hit.headers.get('Cache-Control')).toBe('private, max-age=300');
    await expect(GET(event('domain=example.com', 'https://other.test'))).rejects.toMatchObject({ status: 403 });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('refreshes the normal key on retry and separates each lookup variant', async () => {
    mockCache();
    let count = 0;
    const { GET } = createHandler({
      endpoint: 'example',
      cacheParams: ['domain', 'http'],
      run: async () => ({ count: ++count })
    });
    for (const [query, expected] of [
      ['domain=example.com', 1],
      ['domain=example.com&_=1234', 2],
      ['domain=example.com', 2],
      ['http=1&domain=example.com', 3],
      ['domain=example.com&http=1', 3],
      ['domain=example.org', 4]
    ] as const) {
      expect(await (await GET(event(query))).json()).toEqual({ count: expected });
    }
  });

  it('avoids storing failures and canceled lookups', async () => {
    const cache = mockCache();
    const { GET } = createHandler({
      endpoint: 'example',
      run: async ({ url }) => ({ ok: url.searchParams.get('domain') === 'example.org' })
    });
    const failed = await GET(event('domain=example.com'));
    const canceled = await GET(event('domain=example.org', undefined, AbortSignal.abort()));
    expect(failed.headers.get('Cache-Control')).toBe('no-store');
    expect(canceled.headers.get('Cache-Control')).toBe('no-store');
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('returns the lookup when the cache is unavailable', async () => {
    const cache = mockCache();
    cache.match.mockRejectedValue(new Error('Unavailable'));
    cache.put.mockRejectedValue(new Error('Unavailable'));
    const { GET } = createHandler({ endpoint: 'example', run: async () => ({ ok: true }) });
    expect(await (await GET(event('domain=example.com'))).json()).toEqual({ ok: true });
  });
});
