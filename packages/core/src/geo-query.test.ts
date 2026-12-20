import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { lookupGeo } from './geo-query';
import { UpstreamError } from './upstream-errors';

const SUCCESS = {
  success: true,
  country: 'United States',
  country_code: 'US',
  region: 'California',
  city: 'San Francisco',
  latitude: 37.77,
  longitude: -122.41,
  timezone: { id: 'America/Los_Angeles' },
  connection: { org: 'Cloudflare, Inc.', isp: 'Cloudflare', asn: 13335 }
};

describe('lookupGeo', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('parses a successful response', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(SUCCESS)));

    const geo = await lookupGeo('1.1.1.1');
    expect(geo.ip).toBe('1.1.1.1');
    expect(geo.city).toBe('San Francisco');
    expect(geo.countryCode).toBe('US');
    expect(geo.timezone).toBe('America/Los_Angeles');
    expect(geo.isp).toBe('Cloudflare');
    expect(geo.asn).toBe(13335);
  });

  it('queries ipwho.is with the IP in the path', async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL) => new Response(JSON.stringify(SUCCESS)));
    globalThis.fetch = fetchMock;

    await lookupGeo('2606:4700::1111');
    expect(String(fetchMock.mock.calls[0][0])).toBe('https://ipwho.is/2606%3A4700%3A%3A1111');
  });

  it('throws the service message when success is false', async () => {
    globalThis.fetch = vi.fn(
      async () => new Response(JSON.stringify({ success: false, message: 'Reserved range' }))
    );

    await expect(lookupGeo('1.1.1.1')).rejects.toThrow('Reserved range');
  });

  it('throws UpstreamError on HTTP failure', async () => {
    globalThis.fetch = vi.fn(async () => new Response('rate limited', { status: 429 }));

    await expect(lookupGeo('1.1.1.1')).rejects.toBeInstanceOf(UpstreamError);
  });

  it('labels a 429 explicitly', async () => {
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 429 }));
    await expect(lookupGeo('1.1.1.1')).rejects.toThrow(/rate limit/);
  });

  it('does not send documentation addresses to a location provider', async () => {
    globalThis.fetch = vi.fn();
    await expect(lookupGeo('2001:db8::1')).rejects.toThrow('Documentation');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it.each(['30', 'Sun, 20 Dec 2026 10:00:30 GMT', '86400'])('honors a bounded Retry-After of %s', async retryAfter => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00Z'));
    try {
      const fetch = vi.fn()
        .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': retryAfter } }))
        .mockResolvedValueOnce(Response.json(SUCCESS));
      globalThis.fetch = fetch;
      const delay = retryAfter === '86400' ? 3600 : 30;
      await expect(lookupGeo('1.1.1.1')).rejects.toThrow(String(delay) + ' seconds');
      vi.advanceTimersByTime(delay * 1000 - 1);
      await expect(lookupGeo('8.8.8.8')).rejects.toThrow(/rate limit/);
      expect(fetch).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1);
      expect((await lookupGeo('8.8.8.8')).city).toBe('San Francisco');
    } finally {
      vi.useRealTimers();
    }
  });

  it('nulls missing optional fields', async () => {
    globalThis.fetch = vi.fn(
      async () => new Response(JSON.stringify({ success: true, country: 'Germany' }))
    );

    const geo = await lookupGeo('9.9.9.9');
    expect(geo.country).toBe('Germany');
    expect(geo.city).toBeNull();
    expect(geo.isp).toBeNull();
    expect(geo.asn).toBeNull();
  });
});
