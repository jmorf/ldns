import { afterEach, expect, it, vi } from 'vitest';
import { describeHttps, queryDnsDetailed } from './dns-query';
import { checkDnssec } from './dnssec-check';
import { compareDns, diffDns, dnsSnapshot, queryAllProviders } from './dns-propagation';
import { lookupPtrBatch } from './ptr';

afterEach(() => vi.unstubAllGlobals());
const record = (data: string, type = 1, ttl = 60) => ({ type, ttl, data });
const domain = 'example.com';
const address = { name: domain + '.', type: 1, TTL: 30, data: '192.0.2.1' };

it('merges observed aliases and preserves a zero TTL and Null MX without new calls', async () => {
  const alias = { name: 'www.example.com.', type: 5, TTL: 0, data: 'example.com.' };
  const fetch = vi.fn(async (url: string) => Response.json({Status: 0, Answer: [
    alias, new URL(url).searchParams.get('type') === 'MX' ? { ...address, type: 15, data: '0 .' } : address
  ]}));
  vi.stubGlobal('fetch', fetch);
  const { records } = await queryDnsDetailed('www.example.com', ['A', 'MX']);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(records.CNAME).toEqual([{ owner: 'www.example.com', data: domain, type: 5, ttl: 0 }]);
  expect(records.A[0].owner).toBe(domain);
  expect(records.MX[0].data).toBe('0 .');
});

it('keeps partial failures separate from absent records and NXDOMAIN', async () => {
  vi.stubGlobal('fetch', async (raw: string) => {
    const url = new URL(raw);
    if (url.searchParams.get('type') === 'A') return Response.json({ Status: 0, Answer: [address] });
    if (url.hostname === 'cloudflare-dns.com') return Response.json({ Status: 2, Comment: ['DNSSEC Bogus'] });
    return Response.json({ Status: 0 });
  });
  const { results, issues } = await queryAllProviders(domain, ['A', 'AAAA']);
  expect(issues.cloudflare.AAAA.message).toContain('DNSSEC Bogus');
  expect(compareDns(results, issues, 'AAAA').summary).toBe('2 resolvers agree, 1 unavailable');
  expect(compareDns(results, issues, 'A').summary).toBe('3 resolvers agree');
  issues.google.AAAA = { status: 'nxdomain', message: 'Missing' };
  expect(compareDns(results, issues, 'AAAA').mismatch).toBe(true);
});

it('preserves a previous observation through a failure and ignores TTLs, ordering and equivalent IPs', () => {
  const before = { A: [record('1'), record('2')], TXT: [record('Exact',16)], AAAA: [record('2001:db8::1',28)] };
  const partial = { A: [], TXT: [record('exact',16)], AAAA: [record('2001:DB8:0:0:0:0:0:1',28)] };
  const issues = { A: { status: 'unavailable' as const, message: 'timeout' } };
  const snapshot = dnsSnapshot(before, partial, issues);
  expect(diffDns(before, snapshot, issues)).toMatchObject({
    added: [{ type: 'TXT', data: 'exact' }], removed: [{ type: 'TXT', data: 'Exact' }]
  });
  expect(diffDns(snapshot, { A: [record('2',1,0), record('1')] })).toEqual({added: [],removed: []});
  expect(diffDns(snapshot, { A: [] }).removed).toHaveLength(2);
});

it('uses one DNSSEC request except to diagnose a validation failure', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({Status:3,AD:true}))
    .mockResolvedValueOnce(Response.json({Status:0,AD:true}))
    .mockResolvedValueOnce(Response.json({Status:0,AD:false}))
    .mockResolvedValueOnce(Response.json({Status:2}))
    .mockResolvedValueOnce(Response.json({Status:0}));
  vi.stubGlobal('fetch',fetch);
  expect(await checkDnssec(domain)).toMatchObject({status:'nxdomain', authenticatedData:true});
  expect(await checkDnssec(domain, 'dns-sb')).toMatchObject({status:'secure',resolver:'Cloudflare'});
  expect((await checkDnssec(domain)).status).toBe('insecure');
  expect(fetch).toHaveBeenCalledTimes(3);
  expect((await checkDnssec(domain)).status).toBe('bogus');
  expect(fetch.mock.calls[4][0]).toContain('cd=1');
});

it('preserves the selected resolver and all PTR records and separates errors', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ Status: 0, Answer: ['a.', 'b.'].map(data => ({data, TTL: 1, type:12})) }))
    .mockRejectedValueOnce(new Error('unavailable'));
  vi.stubGlobal('fetch',fetch);
  const result = await lookupPtrBatch(['1.1.1.1','8.8.8.8'],undefined,'google');
  expect(result).toEqual({'1.1.1.1':'a, b','8.8.8.8':null});
  expect(fetch.mock.calls[0][0]).toContain('dns.google');
});

it('interprets HTTPS hints as advertised protocols', () => {
  expect(describeHttps('1 . alpn="h3,h2"')).toBe('HTTP/3 advertised · HTTP/2 advertised');
  expect(describeHttps('0 alias.example.com.')).toBe('Alias alias.example.com.');
  expect(describeHttps('\\# 13 00010000010006026833026832')).toBe('HTTP/3 advertised · HTTP/2 advertised');
  expect(describeHttps('\\# 4 00010000')).toBe('');
  expect(describeHttps('bad data')).toBe('');
});

it('leaves a malformed null MX preference visible for diagnostics', async () => {
  vi.stubGlobal('fetch', async () => Response.json({Status: 0, Answer: [{type:15,TTL:1,data:'5 .'}]}));
  const { records } = await queryDnsDetailed(domain, ['MX']);
  expect(records.MX[0].data).toBe('5 .');
});
