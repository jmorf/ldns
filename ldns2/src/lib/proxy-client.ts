/**
 * Typed client for the /api/* endpoints. Pages and components call these
 * helpers instead of using fetch directly so the URL structure can change
 * without ripple effects.
 */

import { specialIpLabel } from '@ldns/core/ip';
import { NoRdapService, queryRdap } from '@ldns/core/rdap-query';
import { registrationDomain } from '@ldns/core/domain-parser';
import type { WhoisResponse } from '#lib/whois.ts';
import { withTimeout } from '@ldns/core/fetch-utils';
import type {
  ParsedRdapData, AsnInfo, ServerInfo,
  RedirectTrace,
  TechDetection
} from '@ldns/core/types';
import type { SecurityHeaderCheck, AltSvcInfo } from '@ldns/core/security-checks';
import { certificateDays, type TlsCertificate } from '@ldns/core/tls-query';
import type { GeoInfo } from '@ldns/core/geo-query';
import type { DkimResult, SubdomainResult } from '@ldns/core/types';

interface BaseOk {
  observedAt?: string;
  ok: true;
  domain: string;
}
export interface BaseFail {
  ok: false;
  error: string;
  domain?: string;
  /** Stable code identifying the failure mode, where the endpoint surfaces one. */
  reason?: string;
}

export interface ServerResponse extends BaseOk {
  info: ServerInfo | null;
  redirects: RedirectTrace | null;
  tech: TechDetection[];
  altSvc: AltSvcInfo;
  securityHeaders: SecurityHeaderCheck[];
}
export type ServerResult = ServerResponse | BaseFail;

export interface HeadersResponse extends BaseOk {
  url: string;
  status: number;
  headers: Record<string, string>;
}

export interface TlsResponse extends BaseOk {
  certificate: TlsCertificate;
}

export interface SecurityHeadersResponse extends BaseOk {
  url: string;
  status: number;
  headers: Record<string, string>;
  audit: SecurityHeaderCheck[];
}

export interface HstsPreloadResponse extends BaseOk {
  status: string | null;
}

export interface ProbeResult {
  name: string;
  path: string;
  description: string;
  found: boolean;
  status: number | null;
  url: string;
  size: number | null;
}
export interface ProbesResponse extends BaseOk {
  origin: string;
  probes: ProbeResult[];
}

export interface AsnResponse extends AsnInfo {
  ok: true;
}

export interface GeoResponseOk extends GeoInfo {
  ok: true;
}
export type GeoResponse = GeoResponseOk | BaseFail;

export interface SubdomainsResponse extends BaseOk, SubdomainResult {}
export type SubdomainsResult = SubdomainsResponse | BaseFail;

export interface DkimResponse extends BaseOk, DkimResult {}

interface ApiOptions {
  /**
   * Bypass browser + CDN caches. Adds a unique query param so the CDN treats
   * it as a new key, and sets `cache: 'no-store'` so the browser doesn't
   * serve a previous max-age response. Used by retry buttons after a
   * transient upstream failure.
   */
  force?: boolean;
  signal?: AbortSignal;
}

async function api<T>(
  path: string,
  params: Record<string, string>,
  opts: ApiOptions = {}
): Promise<T> {
  const merged = opts.force ? { ...params, _: String(Date.now()) } : params;
  const qs = new URLSearchParams(merged).toString();
  return withTimeout(opts.signal, 40_000, async signal => {
    const res = await fetch(`/api/${path}?${qs}`, { signal, cache: opts.force ? 'no-store' : 'default' });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(text || `${path} returned ${res.status}`);
    }
    const result = await res.json() as T & { ok?: boolean; observedAt?: string };
    const observedAt = res.headers?.get('X-LDNS-Observed-At');
    if (observedAt && result?.ok) result.observedAt = observedAt;
    return result as T;
  });
}

export const proxy = {
  server: (domain: string, useHttp = false, opts?: ApiOptions) =>
    api<ServerResult>('server', useHttp ? { domain, http: '1' } : { domain }, opts),
  headers: (domain: string, opts?: ApiOptions) => api<HeadersResponse>('headers', { domain }, opts),
  tls: async (domain: string, opts?: ApiOptions) => {
    const result = await api<TlsResponse | BaseFail>('tls', { domain }, opts);
    if (result.ok) Object.assign(result.certificate, certificateDays(result.certificate));
    return result;
  },
  asn: (ip: string, opts?: ApiOptions) => api<AsnResponse>('asn', { ip }, opts),
  geo: (ip: string, opts?: ApiOptions) => api<GeoResponse>('geo', { ip }, opts),
  securityHeaders: (domain: string, opts?: ApiOptions) =>
    api<SecurityHeadersResponse>('security/headers', { domain }, opts),
  hstsPreload: (domain: string, opts?: ApiOptions) =>
    api<HstsPreloadResponse>('security/hsts-preload', { domain }, opts),
  probes: (domain: string, opts?: ApiOptions) => api<ProbesResponse>('security/probes', { domain }, opts),
  subdomains: (domain: string, opts?: ApiOptions) =>
    api<SubdomainsResult>('subdomains', { domain }, opts),
  dkim: (domain: string, opts?: ApiOptions) => api<DkimResponse>('dkim', { domain }, opts)
};

/** Keep successes in DNS order even when individual IP lookups finish out of order. */
export async function lookupByIp<T>(
  ips: string[],
  lookup: (ip: string, opts: ApiOptions) => Promise<T>,
  signal: AbortSignal,
  force = false
): Promise<Record<string, T>> {
  const unique = [...new Set(ips)].filter(ip => !specialIpLabel(ip));
  const results = await Promise.allSettled(unique.map(ip => lookup(ip, { signal, force })));
  const data: Record<string, T> = {};
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') data[unique[index]] = result.value;
  });
  return data;
}


/** Only fall back to the site's WHOIS proxy when no RDAP service is listed. */
export async function lookupRegistration(domain: string, signal?: AbortSignal): Promise<ParsedRdapData> {
  try {
    return await queryRdap(domain, signal);
  } catch (error) {
    if (!(error instanceof NoRdapService)) throw error;
  }
  const { parsed, whoisServer } = await api<WhoisResponse>('whois', { domain: registrationDomain(domain) }, { signal });
  if (!parsed.registrar && !parsed.created && !parsed.expires && !parsed.nameservers.length && !parsed.status.length) {
    throw new Error('The WHOIS server returned no recognizable registration fields.');
  }
  return {
    ...parsed, created: parsed.created ?? '', expires: parsed.expires ?? '', updated: parsed.updated ?? '',
    rdapServer: '', whoisServer, dnssecEnabled: null, dnssecData: undefined, events: [], entities: []
  };
}
