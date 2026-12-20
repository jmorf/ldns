import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_RECORD_TYPES } from '@ldns/core/constants';
import { webTabDomain } from '$lib/utils/url';
import { extensionState as state } from './extension-state.svelte';

const fetchMock = vi.fn(async (url: string, options: RequestInit) => {
  const { hostname, searchParams } = new URL(url);
  if (hostname === 'data.iana.org') {
    return Response.json({ services: [[['com'], ['https://rdap.example.com/']]] });
  }
  if (hostname === 'ipwho.is') return Response.json({ success: true, country: 'Canada' });
  if (options.method === 'HEAD') return new Response(null);
  const address = { type: 1, TTL: 60, data: '1.1.1.1' };
  const hasIps = searchParams.get('name') === 'ips.example.com' && searchParams.get('type') === 'A';
  return Response.json({ Status: 0, Answer: hasIps ? [address, address] : [] });
});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  const storage = { get: async () => ({}), set: () => new Promise<void>(() => {}), remove: async () => {} };
  vi.stubGlobal('chrome', { storage: { local: storage, session: storage } });
  state.activeTab = 'dns';
  state.endpoint = 'cloudflare';
});

afterEach(() => {
  state.reset();
  fetchMock.mockClear();
  vi.unstubAllGlobals();
});

it('starts only the displayed DNS records without waiting on browser storage', async () => {
  const pending = state.setDomain('https://www.example.com:443/path?query');
  expect(state.domain).toBe('www.example.com');
  expect(fetchMock).toHaveBeenCalledTimes(DEFAULT_RECORD_TYPES.length);
  await pending;
  expect(state.dnsState.hasData).toBe(true);
  expect(fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get('type')))
    .toEqual(DEFAULT_RECORD_TYPES);
  await state.setActiveTab('subdomains');
  expect(fetchMock).toHaveBeenCalledTimes(DEFAULT_RECORD_TYPES.length);
});

it('reuses pending and completed lookups, refreshes on request and isolates resolver caches', async () => {
  await state.setDomain('mail.example.com');
  const first = state.setActiveTab('email');
  expect(state.setActiveTab('email')).toBe(first);
  await first;
  expect(state.dkimState.data?.probed).toBeGreaterThan(0);
  expect(state.spfEvalState.hasData).toBe(true);
  fetchMock.mockClear();
  await state.setActiveTab('dns');
  await state.setActiveTab('email');
  expect(fetchMock).not.toHaveBeenCalled();
  await state.loadTab('email', true);
  expect(fetchMock.mock.calls.some(([url]) => url.includes('_domainkey'))).toBe(true);
  fetchMock.mockClear();
  await state.setEndpoint('google');
  expect(fetchMock.mock.calls.some(([url]) => url.includes('_domainkey'))).toBe(true);
  expect(fetchMock.mock.calls.every(([url]) => new URL(url).hostname === 'dns.google')).toBe(true);
});

it('looks up a duplicate address once, defers location and waits for the full JSON lookup', async () => {
  await state.setDomain('ips.example.com');
  const urls = fetchMock.mock.calls.map(([url]) => url);
  expect(urls.filter(url => url.includes('type=PTR'))).toHaveLength(1);
  expect(urls.filter(url => url.includes('origin.asn.cymru.com'))).toHaveLength(1);
  expect(urls.every(url => new URL(url).hostname === 'cloudflare-dns.com')).toBe(true);
  await expect(state.prepareExport()).resolves.toBe(true);
  expect(state.geoState.data?.country).toBe('Canada');
  expect(state.rdapState.hasData).toBe(true);
  expect(state.serverState.hasData).toBe(true);
  expect(state.emailState.hasData).toBe(true);
  expect(state.dkimState.hasData).toBe(true);
  expect(state.subdomainState.hasData).toBe(false);
  expect(state.propagationState.hasData).toBe(false);
});

it('cancels old requests and discards superseded exports when the domain changes', async () => {
  const old = state.setDomain('old.example.com');
  const exporting = state.prepareExport();
  const signals = fetchMock.mock.calls.map(([, options]) => options.signal);
  expect(signals.length).toBeGreaterThan(DEFAULT_RECORD_TYPES.length);
  const next = state.setDomain('new.example.com:443');
  expect(signals.every(signal => signal?.aborted)).toBe(true);
  await Promise.all([old, next]);
  await expect(exporting).resolves.toBe(false);
  expect(state.domain).toBe('new.example.com');
  expect(state.dnsState.hasData).toBe(true);
  expect(state.emailState.hasData).toBe(false);
  expect(state.serverState.hasData).toBe(false);
});

it('keeps a DNS failure visible and recovers on refresh', async () => {
  for (const _type of DEFAULT_RECORD_TYPES) fetchMock.mockRejectedValueOnce(new Error('offline'));
  await state.setDomain('down.example.com');
  expect(state.dnsState.error).toBeTruthy();
  expect(state.dnsState.hasData).toBe(false);
  await state.loadTab('dns', true);
  expect(state.dnsState.error).toBe('');
  expect(state.dnsState.hasData).toBe(true);
});

it('only follows web tabs and keeps paths, credentials and queries out of the hostname', () => {
  expect(webTabDomain('https://user:pass@www.example.com/path?q=1')).toBe('www.example.com');
  expect(webTabDomain('http://example.com:8080/path')).toBe('example.com');
  for (const url of ['about:blank', 'file://local.example.com/path', 'moz-extension://a.b', 'invalid']) {
    expect(webTabDomain(url)).toBeNull();
  }
});

it('compares refreshed records in memory and ignores failed checks and TTL changes', async () => {
  let address = '192.0.2.10';
  let ttl = 30;
  const requests = vi.fn(async (url: string) => {
    const type = new URL(url).searchParams.get('type');
    if (type === 'A' && !address) return Response.json({ Status: 2, Comment: 'Temporary failure' });
    return Response.json({ Status: 0, Answer: type === 'A' ? [{ type: 1, TTL: ttl, data: address }] : [] });
  });
  vi.stubGlobal('fetch', requests);
  await state.setDomain('refresh.example.com');
  expect(requests).toHaveBeenCalledTimes(DEFAULT_RECORD_TYPES.length);
  ttl--;
  await state.loadTab('dns', true);
  expect(state.dnsChanges).toEqual({added: [], removed: []});
  address = '';
  await state.loadTab('dns', true);
  expect(state.dnsIssues.A.message).toContain('Temporary failure');
  expect(state.dnsChanges?.removed).toHaveLength(0);
  address = '192.0.2.11';
  await state.loadTab('dns', true);
  expect(state.dnsChanges).toMatchObject({
    added: [{type:'A', data:'192.0.2.11'}], removed: [{type:'A', data:'192.0.2.10'}]
  });
  expect(requests).toHaveBeenCalledTimes(DEFAULT_RECORD_TYPES.length * 4);
  await state.setEndpoint('google');
  expect(state.dnsChanges).toBeNull();
  expect(state.dnsIssues).toEqual({});
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  await state.loadTab('dns', true);
  expect(state.dnsState.error).toContain('offline');
  expect(state.dnsState.data?.A[0].data).toBe('192.0.2.11');
});

it('checks parent CAA only after the user requests it', async () => {
  const requests = vi.fn(async (url: string) => {
    const params = new URL(url).searchParams;
    const found = params.get('name') === 'example.com' && params.get('type') === 'CAA';
    return Response.json({ Status: 0, Answer: found ? [{ type: 257, TTL: 30, data: '0 issue "pki.goog"' }] : [] });
  });
  vi.stubGlobal('fetch', requests);
  await state.setDomain('child.example.com');
  expect(requests).toHaveBeenCalledTimes(DEFAULT_RECORD_TYPES.length);
  await state.checkParentCaa();
  expect(state.caaPolicy.data).toMatchObject({owner:'example.com',issue:['pki.goog']});
  expect(requests).toHaveBeenCalledTimes(DEFAULT_RECORD_TYPES.length + 1);
});

it.each([false, true])('uses a saved Firefox key only with consent (granted %s)', async granted => {
  const request = vi.fn().mockResolvedValue(granted);
  vi.stubGlobal('browser', { permissions: { request } });
  vi.stubGlobal('location', { protocol: 'moz-extension:' });
  await state.setDomain('consent.example.com');
  const authorizations = new Map<string, string | null>();
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const host = new URL(url).hostname;
    authorizations.set(host, new Headers(options.headers).get('Authorization'));
    return host === 'crt.sh' ? new Response(null, { status: 503 }) : Response.json([]);
  });

  await state.loadTab('subdomains', true);
  expect(request).not.toHaveBeenCalled();
  expect(authorizations.get('api.certspotter.com')).toBeNull();

  state.settings.certSpotterKey = 'fixture';
  try {
    await state.loadTab('subdomains', true);
    expect(request).toHaveBeenCalledWith({ data_collection: ['authenticationInfo'] });
    expect(authorizations.get('crt.sh')).toBeNull();
    expect(authorizations.get('api.certspotter.com')).toBe(granted ? 'Bearer fixture' : null);
  } finally {
    delete state.settings.certSpotterKey;
  }
});
