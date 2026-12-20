import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DomainName, QueryConfig } from './state.svelte';
import { clearRdapBootstrapCache } from '@ldns/core';

let domain = new DomainName('');
const queryConfig = new QueryConfig();

// ─── Helpers ─────────────────────────────────────────────────────

/** Build a DoH JSON response for a single record type */
function dnsJsonResponse(answers: Array<{ data: string; TTL: number; type: number }>) {
    return {
        Status: 0,
        Answer: answers,
    };
}

/** Empty DoH JSON response (NXDOMAIN / no records) */
function emptyDnsResponse() {
    return { Status: 3 };
}

/** Mock fetch to return specific responses per URL pattern */
function mockFetch(handlers: Record<string, () => Response | Promise<Response>>) {
    return vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === 'string' ? input : input.toString();
        for (const [pattern, handler] of Object.entries(handlers)) {
            if (url.includes(pattern)) {
                return handler();
            }
        }
        return new Response(JSON.stringify(emptyDnsResponse()), {
            status: 200,
            headers: { 'Content-Type': 'application/dns-json' },
        });
    });
}

function jsonResponse(data: unknown, status = 200): Response {
    return new Response(JSON.stringify(data), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

// ─── Domain Validation ──────────────────────────────────────────

describe('domain validation', () => {
    beforeEach(() => {
        domain = new DomainName('');
    });

    it('isValid returns false for empty name', () => {
        domain = new DomainName('');
        expect(domain.isValid).toBe(false);
    });

    it('isValid returns true for valid domain', () => {
        domain = new DomainName('example.com');
        expect(domain.isValid).toBe(true);
    });

    it('isValid returns true for subdomain', () => {
        domain = new DomainName('sub.example.com');
        expect(domain.isValid).toBe(true);
    });

    it('extracts TLD correctly', () => {
        domain = new DomainName('example.com');
        expect(domain.tld).toBe('com');
    });

    it('extracts TLD for country-code domains', () => {
        domain = new DomainName('example.co.uk');
        expect(domain.tld).toBe('co.uk');
    });

    it('extracts SLD correctly', () => {
        domain = new DomainName('example.com');
        expect(domain.sld).toBe('example');
    });

    it('extracts subdomain correctly', () => {
        domain = new DomainName('blog.example.com');
        expect(domain.subdomain).toBe('blog');
    });

    it('returns empty subdomain for apex domain', () => {
        domain = new DomainName('example.com');
        expect(domain.subdomain).toBe('');
    });

    it('extracts nested subdomain', () => {
        domain = new DomainName('a.b.example.com');
        expect(domain.subdomain).toBe('a.b');
    });

    it('extracts rootDomain correctly', () => {
        domain = new DomainName('sub.example.com');
        expect(domain.rootDomain).toBe('example.com');
    });

    it('rootDomain equals name for apex domain', () => {
        domain = new DomainName('example.com');
        expect(domain.rootDomain).toBe('example.com');
    });

    it('returns empty strings for empty name', () => {
        domain = new DomainName('');
        expect(domain.tld).toBe('');
        expect(domain.sld).toBe('');
        expect(domain.subdomain).toBe('');
        expect(domain.rootDomain).toBe('');
    });
});

// ─── DNS Lookup ─────────────────────────────────────────────────

describe('lookupDnsRecordsWithToolState', () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        domain = new DomainName('example.com');
        domain.resetToolState('dns');
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('queries a single record type', async () => {
        globalThis.fetch = mockFetch({
            'type=A': () => jsonResponse(dnsJsonResponse([
                { data: '93.184.216.34', TTL: 300, type: 1 },
            ])),
        });

        const result = await domain.lookupDnsRecordsWithToolState('A');
        expect(result).not.toBeNull();
        expect(result!.A).toHaveLength(1);
        expect(result!.A[0].data).toBe('93.184.216.34');
        expect(result!.A[0].ttl).toBe(300);
    });

    it('queries multiple record types', async () => {
        // Use exact match patterns to avoid 'type=A' matching 'type=AAAA'
        globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
            const url = typeof input === 'string' ? input : input.toString();
            if (url.includes('type=AAAA')) {
                return jsonResponse(dnsJsonResponse([
                    { data: '2606:2800:220:1:248:1893:25c8:1946', TTL: 300, type: 28 },
                ]));
            }
            if (url.includes('type=A')) {
                return jsonResponse(dnsJsonResponse([
                    { data: '93.184.216.34', TTL: 300, type: 1 },
                ]));
            }
            return jsonResponse(emptyDnsResponse());
        });

        const result = await domain.lookupDnsRecordsWithToolState(['A', 'AAAA']);
        expect(result).not.toBeNull();
        expect(result!.A).toHaveLength(1);
        expect(result!.AAAA).toHaveLength(1);
    });

    it('queries ALL common types', async () => {
        globalThis.fetch = mockFetch({});

        const result = await domain.lookupDnsRecordsWithToolState('ALL');
        expect(result).not.toBeNull();
        // ALL should query: A, AAAA, NS, MX, TXT, SOA, CAA, DNSKEY, HTTPS
        expect(globalThis.fetch).toHaveBeenCalledTimes(9);
    });

    it('sets toolState correctly on success', async () => {
        globalThis.fetch = mockFetch({
            'type=A': () => jsonResponse(dnsJsonResponse([
                { data: '1.2.3.4', TTL: 60, type: 1 },
            ])),
        });

        await domain.lookupDnsRecordsWithToolState('A');
        expect(domain.toolState.dns.loading).toBe(false);
        expect(domain.toolState.dns.error).toBe('');
        expect(domain.toolState.dns.hasData).toBe(true);
        expect(domain.toolState.dns.data).not.toBeNull();
    });

    it('handles empty responses', async () => {
        globalThis.fetch = mockFetch({
            'type=A': () => jsonResponse(emptyDnsResponse()),
        });

        const result = await domain.lookupDnsRecordsWithToolState('A');
        expect(result).not.toBeNull();
        expect(result!.A).toHaveLength(0);
    });

    it('returns null for invalid domain', async () => {
        domain = new DomainName('');
        const result = await domain.lookupDnsRecordsWithToolState('A');
        expect(result).toBeNull();
        expect(domain.toolState.dns.error).toBe('Invalid domain');
    });

    it('strips trailing dots from record data', async () => {
        globalThis.fetch = mockFetch({
            'type=NS': () => jsonResponse(dnsJsonResponse([
                { data: 'ns1.example.com.', TTL: 86400, type: 2 },
            ])),
        });

        const result = await domain.lookupDnsRecordsWithToolState('NS');
        expect(result!.NS[0].data).toBe('ns1.example.com');
    });

    it('keeps successful answers when another type fails', async () => {
        globalThis.fetch = mockFetch({
            'type=A': () => jsonResponse(dnsJsonResponse([{ data: '192.0.2.1', TTL: 60, type: 1 }])),
            'type=NS': () => Promise.reject(new Error('Network error'))
        });
        const result = await domain.lookupDnsRecordsWithToolState(['A', 'NS']);
        expect(result?.A[0].data).toBe('192.0.2.1');
        expect(result?.NS).toEqual([]);
        expect(domain.toolState.dns.hasData).toBe(true);
    });

    it('reports an outage separately from an empty DNS response', async () => {
        globalThis.fetch = vi.fn(() => Promise.reject(new Error('Network error')));
        expect(await domain.lookupDnsRecordsWithToolState('A')).toBeNull();
        expect(domain.toolState.dns.loading).toBe(false);
        expect(domain.toolState.dns.hasData).toBe(false);
        expect(domain.toolState.dns.error).toContain('Cloudflare');
    });

    it('only queries address types and reuses positive answers across pages', async () => {
        globalThis.fetch = mockFetch({
            'type=AAAA': () => jsonResponse(dnsJsonResponse([{ data: '2001:db8::1', TTL: 60, type: 28 }])),
            'type=A': () => jsonResponse(dnsJsonResponse([{ data: '192.0.2.1', TTL: 60, type: 1 }]))
        });
        await domain.lookupDnsRecordsWithToolState('A');
        expect(await domain.lookupAddresses()).toEqual(['192.0.2.1', '2001:db8::1']);
        expect(globalThis.fetch).toHaveBeenCalledTimes(2);
        expect(domain.dnsCheckedAt).toEqual(expect.any(Number));
        expect(domain.cachedTypes).toEqual(['A']);
        await domain.lookupAddresses();
        expect(globalThis.fetch).toHaveBeenCalledTimes(2);
        expect(domain.dnsCheckedAt).toBeNull();
        expect(domain.cachedTypes).toEqual(['A', 'AAAA']);
        domain.resetToolState('dns');
        await domain.lookupAddresses();
        expect(globalThis.fetch).toHaveBeenCalledTimes(4);
    });

    it('isolates answers by domain, resolver and subdomain', async () => {
        globalThis.fetch = mockFetch({
            'type=TXT': () => jsonResponse(dnsJsonResponse([{ data: 'value', TTL: 60, type: 16 }]))
        });
        await domain.lookupDnsRecordsWithToolState('TXT');
        await domain.lookupDnsRecordsWithToolState('TXT', '_dmarc');
        await domain.lookupDnsRecordsWithToolState('TXT', undefined, 'google');
        const other = new DomainName('example.net');
        await other.lookupDnsRecordsWithToolState('TXT');
        expect(globalThis.fetch).toHaveBeenCalledTimes(4);
    });

    it('expires answers at the shortest TTL and never caches empty responses', async () => {
        const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
        try {
            globalThis.fetch = mockFetch({
                'type=A': () => jsonResponse(dnsJsonResponse([
                    { data: '192.0.2.1', TTL: 60, type: 1 },
                    { data: '192.0.2.2', TTL: 2, type: 1 }
                ]))
            });
            await domain.lookupDnsRecordsWithToolState(['A', 'NS']);
            now.mockReturnValue(2000);
            await domain.lookupDnsRecordsWithToolState(['A', 'NS']);
            expect(globalThis.fetch).toHaveBeenCalledTimes(3);
            now.mockReturnValue(3000);
            await domain.lookupDnsRecordsWithToolState('A');
            expect(globalThis.fetch).toHaveBeenCalledTimes(4);
        } finally {
            now.mockRestore();
        }
    });

    it('uses the original address responses for aliases and does not reuse a zero TTL', async () => {
        globalThis.fetch = vi.fn(async () => jsonResponse({ Status: 0, Answer: [
            { name: 'example.com.', data: 'edge.example.net.', type: 5, TTL: 60 },
            { name: 'edge.example.net.', data: '192.0.2.1', type: 1, TTL: 0 }
        ] }));
        expect(await domain.lookupAddresses()).toEqual(['192.0.2.1']);
        expect(globalThis.fetch).toHaveBeenCalledTimes(2);
        expect(domain.toolState.dns.data?.CNAME).toEqual([
            { owner: 'example.com', data: 'edge.example.net', type: 5, ttl: 60 }
        ]);
        expect(domain.toolState.dns.data?.A[0]).toMatchObject({ owner: 'edge.example.net', ttl: 0 });
        await domain.lookupDnsRecordsWithToolState('A');
        expect(globalThis.fetch).toHaveBeenCalledTimes(3);
        expect(domain.dnsChanges).toBeNull();
    });

    it('compares manual refreshes against the last successful answer for each type', async () => {
        domain = new DomainName('example.com');
        let phase = 0;
        const lookup = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
            const v6 = new URL(String(url)).searchParams.get('type') === 'AAAA';
            if ((v6 && phase === 1) || phase === 2) return jsonResponse({ Status: 2, Comment: 'Network issue' });
            return jsonResponse(dnsJsonResponse([{
                type: v6 ? 28 : 1, TTL: 90 - phase, data: v6 ? '2001:db8::' + phase : '192.0.2.1'
            }]));
        });
        globalThis.fetch = lookup;
        await domain.lookupAddresses();
        expect(domain.dnsChanges).toBeNull();
        expect(lookup.mock.calls[0][1]?.cache).not.toBe('no-store');

        phase = 1;
        domain.resetToolState('dns');
        await domain.lookupAddresses();
        expect(lookup.mock.calls[2][1]?.cache).toBe('no-store');
        expect(domain.dnsChanges).toEqual({ added: [], removed: [] });
        expect(domain.dnsIssues.AAAA.status).toBe('unavailable');
        expect(domain.dnsIssues.AAAA.message).toContain('Network issue');

        phase = 2;
        domain.resetToolState('dns');
        await domain.lookupAddresses();
        expect(domain.toolState.dns.error).toContain('SERVFAIL');
        expect(domain.dnsChanges).toBeNull();

        phase = 3;
        domain.resetToolState('dns');
        await domain.lookupAddresses();
        expect(domain.dnsChanges).toMatchObject({
            added: [{ type: 'AAAA', data: '2001:db8::3' }],
            removed: [{ type: 'AAAA', data: '2001:db8::0' }]
        });
        expect(domain.dnsIssues).toEqual({});
        expect(lookup).toHaveBeenCalledTimes(8);
    });

    it('does not compare different resolvers or request scopes', async () => {
        globalThis.fetch = mockFetch({});
        await domain.lookupAddresses();
        domain.resetToolState('dns');
        await domain.lookupDnsRecordsWithToolState('A');
        expect(domain.dnsChanges).toBeNull();
        domain.resetToolState('dns');
        await domain.lookupDnsRecordsWithToolState('A', undefined, 'google');
        expect(domain.dnsChanges).toBeNull();
        expect(domain.dnsIssues.A.status).toBe('nxdomain');
    });

    it('keeps partial resolver failures in the comparison report', async () => {
        globalThis.fetch = vi.fn(async url => {
            const { hostname, searchParams } = new URL(String(url));
            return jsonResponse({ Status: hostname === 'dns.google' && searchParams.get('type') === 'AAAA' ? 2 : 0 });
        });
        const report = await domain.lookupPropagation();
        expect(report?.issues.google.AAAA.status).toBe('unavailable');
        expect(report?.issues.google.A).toBeUndefined();
        expect(report?.unreachable).toEqual([]);
    });

    it('cancels superseded lookups and ignores results that arrive late', async () => {
        let finish!: (response: Response) => void;
        let signal: AbortSignal | undefined;
        globalThis.fetch = vi.fn(async (url, init) => {
            if (String(url).includes('type=NS')) {
                signal = init?.signal ?? undefined;
                return new Promise<Response>(resolve => { finish = resolve; });
            }
            return jsonResponse(emptyDnsResponse());
        });
        const old = domain.lookupDnsRecordsWithToolState('NS');
        await domain.lookupDnsRecordsWithToolState('A');
        expect(signal?.aborted).toBe(true);
        finish(jsonResponse(dnsJsonResponse([{ data: 'old.example.com', TTL: 60, type: 2 }])));
        expect(await old).toBeNull();
        expect(domain.toolState.dns.data).toEqual({ A: [] });
    });

    it('never sends new lookups after leaving the domain', async () => {
        globalThis.fetch = mockFetch({});
        domain.cancel();
        expect(domain.signal.aborted).toBe(true);
        expect(await domain.lookupDnsRecordsWithToolState('A')).toBeNull();
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });
});

// ─── RDAP Lookup ────────────────────────────────────────────────

describe('lookupRdap', () => {
    let originalFetch: typeof globalThis.fetch;

    // RDAP queries are two-step now (shared @ldns/core implementation):
    // IANA's bootstrap file maps the TLD to the registry's RDAP server,
    // then the registry is queried directly.
    const BOOTSTRAP = {
        services: [[['com'], ['https://rdap.example-registry.test/']]]
    };

    /** Serve the IANA bootstrap fixture and route registry queries to `registry` */
    function mockRdap(registry: () => Response | Promise<Response>) {
        globalThis.fetch = mockFetch({
            'data.iana.org': () => jsonResponse(BOOTSTRAP),
            'rdap.example-registry.test': registry
        });
    }

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        domain = new DomainName('example.com');
        domain.resetToolState('rdap');
        // The bootstrap file is memoized module-wide; isolate each test.
        clearRdapBootstrapCache();
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('parses RDAP response correctly', async () => {
        const rdapResponse = {
            ldhName: 'example.com',
            handle: 'D1234-EXAMPLE',
            status: ['active', 'clientTransferProhibited'],
            events: [
                { eventAction: 'registration', eventDate: '2010-01-01T00:00:00Z' },
                { eventAction: 'expiration', eventDate: '2030-01-01T00:00:00Z' },
                { eventAction: 'last changed', eventDate: '2024-06-15T12:00:00Z' },
            ],
            entities: [
                {
                    roles: ['registrar'],
                    handle: 'R1234',
                    vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar Inc.']]],
                },
            ],
            nameservers: [
                { ldhName: 'ns1.example.com' },
                { ldhName: 'ns2.example.com' },
            ],
            secureDNS: { delegationSigned: true },
        };

        mockRdap(() => jsonResponse(rdapResponse));

        const result = await domain.lookupRdap();
        expect(result).not.toBeNull();
        expect(result!.domainName).toBe('example.com');
        expect(result!.status).toEqual(['active', 'clientTransferProhibited']);
        expect(result!.nameservers).toEqual(['ns1.example.com', 'ns2.example.com']);
        expect(result!.created).toBe('2010-01-01T00:00:00Z');
        expect(result!.expires).toBe('2030-01-01T00:00:00Z');
        expect(result!.updated).toBe('2024-06-15T12:00:00Z');
        expect(result!.registrar).toBe('Example Registrar Inc.');
        expect(result!.dnssecEnabled).toBe(true);
    });

    it('sets toolState on success', async () => {
        mockRdap(() => jsonResponse({
            ldhName: 'example.com',
            status: ['active'],
            events: [],
            entities: [],
            nameservers: [],
        }));

        await domain.lookupRdap();
        expect(domain.toolState.rdap.loading).toBe(false);
        expect(domain.toolState.rdap.hasData).toBe(true);
        expect(domain.toolState.rdap.error).toBe('');
    });

    it('handles 404 (domain not found)', async () => {
        mockRdap(() => new Response('Not found', { status: 404 }));

        const result = await domain.lookupRdap();
        expect(result).toBeNull();
        expect(domain.toolState.rdap.error).toContain('not found');
    });

    it('explains TLDs with no RDAP service', async () => {
        domain = new DomainName('example.de');
        mockRdap(() => jsonResponse({}));

        const result = await domain.lookupRdap();
        expect(result).toBeNull();
        expect(domain.toolState.rdap.error).toContain('does not provide RDAP');
    });

    it('handles missing optional fields', async () => {
        mockRdap(() => jsonResponse({
            ldhName: 'example.com',
        }));

        const result = await domain.lookupRdap();
        expect(result).not.toBeNull();
        expect(result!.status).toEqual([]);
        expect(result!.nameservers).toEqual([]);
        expect(result!.registrar).toBeNull();
        expect(result!.dnssecEnabled).toBeNull();
    });

    it('returns null for invalid domain', async () => {
        domain = new DomainName('');
        const result = await domain.lookupRdap();
        expect(result).toBeNull();
    });
});

// ─── Email Record Lookup ────────────────────────────────────────

describe('lookupEmailRecords', () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        domain = new DomainName('example.com');
        domain.resetToolState('email');
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('identifies email as enabled when MX records exist', async () => {
        globalThis.fetch = mockFetch({
            'type=MX': () => jsonResponse(dnsJsonResponse([
                { data: '10 aspmx.l.google.com.', TTL: 300, type: 15 },
            ])),
            'type=TXT': () => jsonResponse(dnsJsonResponse([
                { data: '"v=spf1 include:_spf.google.com ~all"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result).not.toBeNull();
        expect(result!.isEmailEnabled).toBe(true);
        expect(result!.mx).toHaveLength(1);
    });

    it('identifies email provider from MX records', async () => {
        globalThis.fetch = mockFetch({
            'type=MX': () => jsonResponse(dnsJsonResponse([
                { data: '1 aspmx.l.google.com.', TTL: 300, type: 15 },
                { data: '5 alt1.aspmx.l.google.com.', TTL: 300, type: 15 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.provider).toContain('Google');
    });

    it('parses SPF records from TXT', async () => {
        globalThis.fetch = mockFetch({
            'name=example.com&type=TXT': () => jsonResponse(dnsJsonResponse([
                { data: '"v=spf1 include:_spf.google.com -all"', TTL: 300, type: 16 },
                { data: '"unrelated-txt-record"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.spf).toHaveLength(1);
        expect(result!.spfAnalysis).not.toBeNull();
        expect(result!.spfAnalysis!.policy).toBe('fail');
    });

    it('parses DMARC records', async () => {
        globalThis.fetch = mockFetch({
            '_dmarc': () => jsonResponse(dnsJsonResponse([
                { data: '"v=DMARC1; p=reject; rua=mailto:dmarc@example.com"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.dmarc).toHaveLength(1);
        expect(result!.dmarcAnalysis).not.toBeNull();
        expect(result!.dmarcAnalysis!.policy).toBe('reject');
        expect(result!.dmarcAnalysis!.strictness).toBe('high');
    });

    it('handles no email records', async () => {
        globalThis.fetch = mockFetch({});

        const result = await domain.lookupEmailRecords();
        expect(result!.isEmailEnabled).toBe(false);
        expect(result!.mx).toHaveLength(0);
    });

    it('returns null for invalid domain', async () => {
        domain = new DomainName('');
        const result = await domain.lookupEmailRecords();
        expect(result).toBeNull();
    });
});

// ─── SPF Parsing (via lookupEmailRecords) ───────────────────────

describe('SPF parsing', () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        domain = new DomainName('example.com');
        domain.resetToolState('email');
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('detects softfail policy (~all)', async () => {
        globalThis.fetch = mockFetch({
            'name=example.com&type=TXT': () => jsonResponse(dnsJsonResponse([
                { data: '"v=spf1 include:_spf.google.com ~all"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.spfAnalysis!.policy).toBe('softfail');
    });

    it('detects hardfail policy (-all)', async () => {
        globalThis.fetch = mockFetch({
            'name=example.com&type=TXT': () => jsonResponse(dnsJsonResponse([
                { data: '"v=spf1 include:_spf.google.com -all"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.spfAnalysis!.policy).toBe('fail');
    });

    it('extracts email providers from SPF includes', async () => {
        globalThis.fetch = mockFetch({
            'name=example.com&type=TXT': () => jsonResponse(dnsJsonResponse([
                { data: '"v=spf1 include:_spf.google.com include:sendgrid.net ~all"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.spfAnalysis!.providers).toContain('Google Workspace');
        expect(result!.spfAnalysis!.providers).toContain('SendGrid');
    });
});

// ─── DMARC Parsing (via lookupEmailRecords) ─────────────────────

describe('DMARC parsing', () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
        originalFetch = globalThis.fetch;
        domain = new DomainName('example.com');
        domain.resetToolState('email');
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    it('parses quarantine policy', async () => {
        globalThis.fetch = mockFetch({
            '_dmarc': () => jsonResponse(dnsJsonResponse([
                { data: '"v=DMARC1; p=quarantine; pct=50"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.dmarcAnalysis!.policy).toBe('quarantine');
        expect(result!.dmarcAnalysis!.percentage).toBe(50);
        expect(result!.dmarcAnalysis!.strictness).toBe('medium');
    });

    it('parses none policy', async () => {
        globalThis.fetch = mockFetch({
            '_dmarc': () => jsonResponse(dnsJsonResponse([
                { data: '"v=DMARC1; p=none; rua=mailto:reports@example.com"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.dmarcAnalysis!.policy).toBe('none');
        expect(result!.dmarcAnalysis!.strictness).toBe('low');
        expect(result!.dmarcAnalysis!.reportingAddresses.aggregate).toContain('reports@example.com');
    });

    it('extracts subdomain policy', async () => {
        globalThis.fetch = mockFetch({
            '_dmarc': () => jsonResponse(dnsJsonResponse([
                { data: '"v=DMARC1; p=reject; sp=quarantine"', TTL: 300, type: 16 },
            ])),
        });

        const result = await domain.lookupEmailRecords();
        expect(result!.dmarcAnalysis!.policy).toBe('reject');
        expect(result!.dmarcAnalysis!.subdomainPolicy).toBe('quarantine');
    });
});

// ─── resetToolState ─────────────────────────────────────────────

describe('resetToolState', () => {
    it('resets dns tool state', () => {
        domain.toolState.dns = {
            loading: true,
            error: 'something',
            data: { A: [] },
            hasData: true,
        };

        domain.resetToolState('dns');

        expect(domain.toolState.dns.loading).toBe(false);
        expect(domain.toolState.dns.error).toBe('');
        expect(domain.toolState.dns.data).toBeNull();
        expect(domain.toolState.dns.hasData).toBe(false);
    });

    it('resets email tool state', () => {
        domain.resetToolState('email');
        expect(domain.toolState.email.loading).toBe(false);
        expect(domain.toolState.email.data).toBeNull();
    });

    it('resets rdap tool state', () => {
        domain.resetToolState('rdap');
        expect(domain.toolState.rdap.data).toBeNull();
    });

    it('resets server tool state', () => {
        domain.resetToolState('server');
        expect(domain.toolState.server.data).toBeNull();
    });

    it('resets security tool state', () => {
        domain.resetToolState('security');
        expect(domain.toolState.security.data).toBeNull();
    });
});

// ─── QueryConfig ────────────────────────────────────────────────

describe('queryConfig', () => {
    it('defaults to cloudflare endpoint', () => {
        expect(queryConfig.endpoint).toBe('cloudflare');
    });

    it('only forwards supported, non-default resolvers to other tools', () => {
        expect(new DomainName('example.com', 'google').queryConfig.search).toBe('?ep=google');
        expect(new DomainName('example.com', 'dns-sb').queryConfig.search).toBe('?ep=dns-sb');
        expect(new DomainName('example.com', 'cloudflare').queryConfig.search).toBe('');
        expect(new DomainName('example.com', 'unknown').queryConfig.search).toBe('');
    });

    it('returns correct cloudflare URL', () => {
        queryConfig.endpoint = 'cloudflare';
        expect(queryConfig.endpointUrl).toBe('https://cloudflare-dns.com/dns-query');
    });

    it('returns correct google URL', () => {
        queryConfig.endpoint = 'google';
        expect(queryConfig.endpointUrl).toBe('https://dns.google/resolve');
    });

    it('returns correct dns-sb URL', () => {
        queryConfig.endpoint = 'dns-sb';
        expect(queryConfig.endpointUrl).toBe('https://doh.dns.sb/dns-query');
    });

    it('returns display name', () => {
        queryConfig.endpoint = 'cloudflare';
        expect(queryConfig.endpointName).toBe('Cloudflare');
        queryConfig.endpoint = 'google';
        expect(queryConfig.endpointName).toBe('Google');
        queryConfig.endpoint = 'dns-sb';
        expect(queryConfig.endpointName).toBe('DNS.SB');
    });
});
