import { describe, it, expect, vi, afterEach } from 'vitest';
import { clearRdapBootstrapCache } from '@ldns/core/rdap-bootstrap';
import { lookupByIp, proxy, lookupRegistration } from './proxy-client';

describe('lookupByIp', () => {
    it('keeps results in DNS order, skips failed IPs and only queries each IP once', async () => {
        let finish!: (value: string) => void;
        const lookup = vi.fn(async (ip: string) => {
            if (ip === '1.1.1.2') throw new Error('No response');
            if (ip === '1.1.1.1') return new Promise<string>(resolve => { finish = resolve; });
            return 'third';
        });
        const batch = lookupByIp(
            ['1.1.1.1', '1.1.1.2', '1.1.1.3', '1.1.1.1', '192.0.2.1', '::1'],
            lookup, new AbortController().signal
        );
        finish('first');
        expect(Object.entries(await batch)).toEqual([['1.1.1.1', 'first'], ['1.1.1.3', 'third']]);
        expect(lookup).toHaveBeenCalledTimes(3);
    });
});

describe('API cancellation', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('does not send requests for a closed domain session', async () => {
        const fetch = vi.fn();
        vi.stubGlobal('fetch', fetch);
        await expect(proxy.asn('1.1.1.1', { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
        expect(fetch).not.toHaveBeenCalled();
    });
});

describe('WHOIS fallback', () => {
    afterEach(() => {
        clearRdapBootstrapCache();
        vi.unstubAllGlobals();
    });

    it('queries only the registered name with WHOIS when IANA lists no RDAP service', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(Response.json({ services: [] }))
            .mockResolvedValueOnce(Response.json({
                whoisServer: 'whois.example.de',
                parsed: { domainName: 'example.de', registrar: 'Test', nameservers: [], status: [] }
            }));
        vi.stubGlobal('fetch', fetch);
        const result = await lookupRegistration('www.example.de');
        expect(result.whoisServer).toBe('whois.example.de');
        expect(result.dnssecEnabled).toBeNull();
        expect(fetch.mock.calls[1][0]).toBe('/api/whois?domain=example.de');
    });

    it('does not send the domain to WHOIS when a registry rejects the request', async () => {
        const fetch = vi.fn()
            .mockResolvedValueOnce(Response.json({ services: [[['com'], ['https://example.com/']]] }))
            .mockResolvedValueOnce(new Response(null, { status: 429 }));
        vi.stubGlobal('fetch', fetch);
        await expect(lookupRegistration('www.example.com')).rejects.toThrow(/429/);
        expect(fetch).toHaveBeenCalledTimes(2);
    });
});
