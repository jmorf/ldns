import { fetchJson } from './fetch-utils';
import { ipv4ToInt, expandIPv6 } from './ip';
import type { DnsResponse } from './types';

/**
 * SSRF guard for the /api/server endpoint.
 *
 * The proxy fetches arbitrary user-supplied domains. Without these checks an
 * attacker could point us at internal Cloudflare infrastructure, RFC1918
 * addresses, or .local/.internal hosts. We block:
 *
 *   - obviously bogus inputs (non-domain strings, IP literals)
 *   - reserved / loopback / private / CGNAT / link-local IPv4 + IPv6 ranges
 *     after DNS resolution
 *   - .local, .internal, .arpa, .test, .invalid, .localhost TLDs
 *
 * Resolution uses Cloudflare DoH (1.1.1.1) so it works inside Workers.
 */

const FORBIDDEN_TLDS = new Set([
  'local',
  'internal',
  'arpa',
  'test',
  'invalid',
  'localhost',
  'example',
  'onion'
]);

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,58}[a-z0-9])$/i;

export function isPlausibleDomain(input: string): boolean {
  if (!input || input.length > 253) return false;
  if (!DOMAIN_RE.test(input)) return false;
  const tld = input.toLowerCase().split('.').pop()!;
  return !FORBIDDEN_TLDS.has(tld);
}

const PRIVATE_IPV4 = ([
  ['0.0.0.0', 8], // current network
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // reserved
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4] // reserved
] as const).map(([base, bits]) => ({
  network: ipv4ToInt(base)!,
  mask: 0xffffffff << (32 - bits)
}));

export function isPrivateIPv4(ip: string): boolean {
  const value = ipv4ToInt(ip);
  return value !== null && PRIVATE_IPV4.some(({ network, mask }) => (value & mask) === (network & mask));
}

export function isPrivateIPv6(ip: string): boolean {
  const h = expandIPv6(ip);
  if (!h) return false;

  const [h0, h1, h2, h3, h4, h5, h6, h7] = h;

  // Unspecified :: and loopback ::1
  if (h.every((x) => x === 0)) return true;
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0 && h6 === 0 && h7 === 1) return true;

  if ((h0 & 0xff00) === 0xff00) return true; // multicast
  if ((h0 & 0xfe00) === 0xfc00) return true; // unique-local fc00::/7
  if ((h0 & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  if ((h0 & 0xffc0) === 0xfec0) return true; // deprecated site-local fec0::/10

  // Embedded-IPv4 forms: re-check the trailing 32 bits as IPv4.
  const intToV4 = (n: number) =>
    [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff].join('.');
  const tailV4 = intToV4((((h6 << 16) >>> 0) + h7) >>> 0);

  // IPv4-mapped ::ffff:0:0/96 and IPv4-compatible ::/96 (e.g. ::127.0.0.1)
  if (h0 === 0 && h1 === 0 && h2 === 0 && h3 === 0 && h4 === 0) {
    if (h5 === 0xffff) return isPrivateIPv4(tailV4);
    if (h5 === 0 && (h6 !== 0 || h7 !== 0)) return isPrivateIPv4(tailV4);
  }
  // NAT64 well-known prefix 64:ff9b::/96
  if (h0 === 0x0064 && h1 === 0xff9b && h2 === 0 && h3 === 0 && h4 === 0 && h5 === 0) {
    return isPrivateIPv4(tailV4);
  }
  // 6to4 2002::/16 embeds the IPv4 in hextets 2 and 3.
  if (h0 === 0x2002) {
    return isPrivateIPv4(intToV4((((h1 << 16) >>> 0) + h2) >>> 0));
  }

  return false;
}

/**
 * Resolve A + AAAA via Cloudflare DoH and reject if any record is private.
 *
 * Every rejection returns the SAME opaque reason. Distinct messages
 * ("does not resolve" vs "private address") would let an attacker point a
 * domain they control at chosen IPs and read back how our resolver classifies
 * them, a free internal-range probing oracle. The specific cause stays
 * server-side.
 */
const REJECTED = 'Cannot look up this domain';

export async function ensurePublicHost(
  domain: string,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const denied = { ok: false, reason: REJECTED } as const;
  if (!isPlausibleDomain(domain)) return denied;

  // Both families must answer successfully. A valid empty family is fine.
  const resolve = async (type: 'A' | 'AAAA') => {
    const { data } = await fetchJson<DnsResponse>(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${type}`,
      { headers: { Accept: 'application/dns-json' }, redirect: 'manual', signal },
      5_000
    );
    if (data?.Status !== 0 || data.TC) throw new Error(REJECTED);
    return (data.Answer ?? []).filter(a => a.type === 1 || a.type === 28);
  };

  try {
    const addresses = (await Promise.all([resolve('A'), resolve('AAAA')])).flat();
    if (!addresses.length) return denied;
    for (const { type, data } of addresses) {
      if (type === 1 && (ipv4ToInt(data) === null || isPrivateIPv4(data))) return denied;
      if (type === 28 && (!expandIPv6(data) || isPrivateIPv6(data))) return denied;
    }
    return { ok: true };
  } catch {
    return denied;
  }
}

/** Return the normalized hostname for DNS validation, or null for public literals. */
function redirectHost(rawUrl: string): string | null {
  const url = new URL(rawUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) {
    throw new Error(REJECTED);
  }
  const host = url.hostname.replace(/\.$/, '');
  if (ipv4ToInt(host) !== null) {
    if (isPrivateIPv4(host)) throw new Error(REJECTED);
    return null;
  }
  if (host.startsWith('[')) {
    if (isPrivateIPv6(host.slice(1, -1))) throw new Error(REJECTED);
    return null;
  }
  if (!isPlausibleDomain(host)) throw new Error(REJECTED);
  return host;
}

/** Syntactic checks only. Server fetches use createPublicUrlGuard as well. */
export function assertRedirectTarget(rawUrl: string): void {
  redirectHost(rawUrl);
}

/** Share checks only within a single redirect chain, after verifying the initial domain. */
export function createPublicUrlGuard(verifiedDomain: string, signal?: AbortSignal) {
  const verified = new Set([verifiedDomain.toLowerCase()]);
  return async (url: string) => {
    const host = redirectHost(url);
    if (!host || verified.has(host)) return;
    if (!(await ensurePublicHost(host, signal)).ok) throw new Error(REJECTED);
    verified.add(host);
  };
}
