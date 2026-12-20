import { afterEach, expect, it, vi } from 'vitest';
import { queryDkim } from './dkim-query';

afterEach(() => vi.unstubAllGlobals());

it('distinguishes failed lookups from selectors with no records', async () => {
  const fetch = vi.fn(async () => Response.json({ Status: 3 }));
  fetch.mockResolvedValueOnce(Response.json({ Status: 2 }));
  vi.stubGlobal('fetch', fetch);
  expect(await queryDkim('example.com')).toMatchObject({ found: 0, failed: 1, probed: 21 });
});

it('reports a resolver outage instead of an empty result', async () => {
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  await expect(queryDkim('example.com')).rejects.toThrow(/No selectors/);
});

it('keeps key records separate and excludes invalid and revoked keys from the published count', async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const selector = new URL(url).searchParams.get('name')!.split('.')[0];
    const records: Record<string, string[]> = {
      default: ['v=DKIM1; p=', 'p='],
      google: ['v=DKIM1; p=invalid!', 'p=YWJj', 'v=DKIM1; k=ed25519; p=YWJj'],
      selector1: ['k=ed25519; p=' + btoa('x'.repeat(32)), 'unrelated=record']
    };
    return Response.json({ Status: 0, Answer: (records[selector] ?? []).map(data => ({ type: 16, data, TTL: 300 })) });
  });
  const data = await queryDkim('example.com');
  expect(data.found).toBe(1);
  expect(data.selectors.map(key => key.status)).toEqual(['revoked', 'revoked', 'invalid', 'invalid', 'invalid', 'published']);
});
