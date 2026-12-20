import { describe, it, expect, vi, beforeEach } from 'vitest';
import { emailSummary, mxStatus, queryDmarc, queryEmailRecords, tlsRptSummary } from './email-query';

// Mock fetch globally
const mockFetch = vi.fn();
globalThis.fetch = mockFetch;

describe('queryEmailRecords', () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it('should query email records successfully', async () => {
    mockFetch.mockImplementation((url: string) => {
      const urlObj = new URL(url);
      const name = urlObj.searchParams.get('name');
      const type = urlObj.searchParams.get('type');

      if (type === 'MX' && name === 'example.com') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            Status: 0,
            Answer: [
              { data: '10 aspmx.l.google.com.', TTL: 300, type: 15 }
            ]
          })
        });
      }

      if (type === 'TXT' && name === 'example.com') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            Status: 0,
            Answer: [
              { data: 'v=spf1 include:_spf.google.com -all', TTL: 300, type: 16 }
            ]
          })
        });
      }

      if (type === 'TXT' && name === '_dmarc.example.com') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            Status: 0,
            Answer: [
              { data: 'v=DMARC1; p=reject; rua=mailto:dmarc@example.com', TTL: 300, type: 16 }
            ]
          })
        });
      }

      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ Status: 0 })
      });
    });

    const result = await queryEmailRecords('example.com');

    expect(result.isEmailEnabled).toBe(true);
    expect(result.mx).toHaveLength(1);
    expect(result.spf).toHaveLength(1);
    expect(result.dmarc).toHaveLength(1);
    expect(result.provider).toContain('Google');
    expect(result.spfAnalysis).not.toBeNull();
    expect(result.dmarcAnalysis).not.toBeNull();
    expect(result.dmarcAnalysis?.policy).toBe('reject');
  });

  it('should detect Microsoft 365 as provider', async () => {
    mockFetch.mockImplementation((url: string) => {
      const urlObj = new URL(url);
      const name = urlObj.searchParams.get('name');
      const type = urlObj.searchParams.get('type');

      if (type === 'MX' && name === 'example.com') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            Status: 0,
            Answer: [
              { data: '10 example-com.mail.protection.outlook.com.', TTL: 300, type: 15 }
            ]
          })
        });
      }

      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ Status: 0 })
      });
    });

    const result = await queryEmailRecords('example.com');

    expect(result.provider).toBe('Microsoft 365');
  });

  it('should handle domains without email', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ Status: 0 })
    });

    const result = await queryEmailRecords('example.com');

    expect(result.isEmailEnabled).toBe(false);
    expect(result.mx).toHaveLength(0);
    expect(result.provider).toBe('');
  });

  it('should filter SPF records correctly', async () => {
    mockFetch.mockImplementation((url: string) => {
      const urlObj = new URL(url);
      const name = urlObj.searchParams.get('name');
      const type = urlObj.searchParams.get('type');

      if (type === 'TXT' && name === 'example.com') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({
            Status: 0,
            Answer: [
              { data: 'v=spf1 -all', TTL: 300, type: 16 },
              { data: 'google-site-verification=abc123', TTL: 300, type: 16 }
            ]
          })
        });
      }

      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ Status: 0 })
      });
    });

    const result = await queryEmailRecords('example.com');

    expect(result.spf).toHaveLength(1);
    expect(result.txt).toHaveLength(2);
  });
});

describe('email DNS evidence', () => {
  function zone(records: Record<string, string[] | number>) {
    mockFetch.mockReset().mockImplementation(async (url: string) => {
      const params = new URL(url).searchParams;
      const type = params.get('type');
      const result = records[type === 'MX' ? 'MX' : params.get('name')!] ?? [];
      return Response.json(typeof result === 'number' ? { Status: result } : {
        Status: 0, Answer: result.map(data => ({ data, TTL: 300, type: type === 'MX' ? 15 : 16 }))
      });
    });
  }

  it('distinguishes Null MX, conflicting records, implicit fallback and NXDOMAIN', async () => {
    zone({ MX: ['0 .'] });
    const decline = await queryEmailRecords('example.com');
    expect(mxStatus(decline.mx)).toBe('null');
    expect(decline.isEmailEnabled).toBe(false);
    expect(decline.provider).toBe('');
    zone({ MX: ['0 .', '10 mail.example.com.'] });
    expect(mxStatus((await queryEmailRecords('example.com')).mx)).toBe('conflict');
    zone({});
    expect(mxStatus((await queryEmailRecords('example.com')).mx)).toBe('implicit');
    zone({ MX: 3 });
    expect((await queryEmailRecords('example.com')).nonexistent).toBe(true);
  });

  it('matches provider suffixes on DNS label boundaries', async () => {
    zone({ MX: ['10 aspmx.l.google.com.example.org.', '20 notoutlook.com.'] });
    expect((await queryEmailRecords('example.com')).provider).toBe('Custom / Other');
  });

  it('keeps siblings on a failed query and checks TLS reporting once', async () => {
    zone({ MX: 2, '_smtp._tls.example.com': ['v=TLSRPTv1; rua=mailto:tls@example.com'], 'example.com': ['v=spf1 all'] });
    const data = await queryEmailRecords('example.com');
    expect(data.unavailable).toEqual(['MX']);
    expect(emailSummary('example.com', data).map(stat => stat.value)).toEqual(['Unavailable', 'Allows anyone', 'None found']);
    expect(tlsRptSummary(data.tlsRpt)).toContain('mailto:tls@example.com');
    expect(mockFetch.mock.calls.filter(([url]) => url.includes('_smtp._tls.'))).toHaveLength(1);
  });

  it('discards duplicate policies at one level and finds the inherited policy', async () => {
    zone({
      'a.example.com': ['v=spf1 -all', 'v=spf1 ~all', 'v=spf10 ignore'],
      '_dmarc.a.example.com': ['v=DMARC1; p=none', 'v=DMARC1; p=reject'],
      '_dmarc.example.com': ['v=DMARC1; p=reject; sp=none; psd=n']
    });
    const data = await queryEmailRecords('a.example.com');
    expect(data.spf).toHaveLength(2);
    expect(data.spfAnalysis).toBeNull();
    expect(data.dmarcConflicts).toEqual(['a.example.com']);
    expect(data.dmarcSource).toBe('example.com');
    expect(data.dmarcAnalysis?.subdomainPolicy).toBe('none');
  });

  it('limits a deep DMARC walk to eight names', async () => {
    zone({});
    await queryDmarc('a.b.c.d.e.f.g.h.i.example.com');
    expect(mockFetch).toHaveBeenCalledTimes(8);
    expect(mockFetch.mock.calls[1][0]).toContain('_dmarc.e.f.g.h.i.example.com');
  });

  it('stops at a public suffix and prefers the organization directly beneath it', async () => {
    zone({ '_dmarc.example.co.uk': ['v=DMARC1; p=reject'], '_dmarc.co.uk': ['v=DMARC1; p=none; psd=y'] });
    expect((await queryDmarc('a.example.co.uk')).dmarcSource).toBe('example.co.uk');
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('reports outages and propagates cancellation', async () => {
    mockFetch.mockRejectedValue(new Error('unavailable'));
    await expect(queryEmailRecords('example.com')).rejects.toThrow('Email DNS lookups failed');
    await expect(queryEmailRecords('example.com', 'google', AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
  });
});
