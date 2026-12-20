import { afterEach, expect, it, vi } from 'vitest';
import { analyzeServer, fetchServerInfo } from './server-info';

afterEach(() => vi.unstubAllGlobals());

it('uses a single request for status, headers and timing', async () => {
  const fetch = vi.fn(async () => new Response(null, { headers: { server: 'fixture' } }));
  vi.stubGlobal('fetch', fetch);
  const analysis = await analyzeServer('example.com');
  expect(analysis.redirects).toBeNull();
  expect(analysis.info?.server).toBe('fixture');
  expect(fetch).toHaveBeenCalledExactlyOnceWith('https://example.com',
    expect.objectContaining({ method: 'HEAD', credentials: 'omit' }));
});

it('uses GET for an unsupported HEAD and discards the response body', async () => {
  const cancel = vi.fn();
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 405 }))
    .mockResolvedValueOnce(new Response(new ReadableStream({ cancel })));
  vi.stubGlobal('fetch', fetch);
  expect((await fetchServerInfo('example.com')).status).toBe(200);
  expect(fetch.mock.calls.map(([, init]) => init.method)).toEqual(['HEAD', 'GET']);
  expect(cancel).toHaveBeenCalledOnce();
});

it('checks a new target before attempting a request and never retries a denied redirect', async () => {
  const fetch = vi.fn(async () => Response.redirect('https://second.example.com'));
  vi.stubGlobal('fetch', fetch);
  const guard = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
  await expect(analyzeServer('example.com', { guard })).rejects.toThrow('denied');
  expect(guard).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenCalledOnce();
});

it('reuses the browser follow response for an opaque redirect', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce({ type: 'opaqueredirect', status: 0 })
    .mockResolvedValueOnce({ url: 'https://www.example.com/', headers: new Headers(), status: 200 });
  vi.stubGlobal('fetch', fetch);
  const { info, redirects } = await analyzeServer('example.com');
  expect(redirects?.redirectCount).toBe(1);
  expect(redirects?.hops[0].status).toBe(0);
  expect(info?.url).toBe('https://www.example.com/');
  expect(fetch).toHaveBeenCalledTimes(2);
});
