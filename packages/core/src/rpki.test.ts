import { afterEach, it, vi, expect } from 'vitest';
import { checkRpki } from './rpki';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['valid', 'Valid.'],
  ['invalid_asn', 'Invalid ASN.'],
  ['invalid_length', 'Invalid length.'],
  ['unknown', 'No covering']
])('interprets %s RPKI responses and sends only ASN and prefix', async (status, expected) => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ data: { status } }));
  vi.stubGlobal('fetch', fetch);
  expect(await checkRpki(13335, '1.1.1.0/24')).toContain(expected);
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    'https://stat.ripe.net/data/rpki-validation/data.json?resource=13335&prefix=1.1.1.0%2F24',
    expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' })
  );
});

it('rejects invalid or special inputs locally', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  for (const prefix of ['1.1.1.1', '1.1.1.1/33', '::1/128', '10.1.2.0/24']) {
    await expect(checkRpki(123, prefix)).rejects.toThrow(/Invalid/);
  }
  await expect(checkRpki(0, '8.8.8.0/24')).rejects.toThrow(/Invalid/);
  expect(fetch).not.toHaveBeenCalled();
});
