import type { DnsEndpoint } from './types';
import { queryDns } from './dns-query';
import { ipv4ToInt, expandIPv6 } from './ip';

export function reverseIPv4(ip: string): string {
  return ip.split('.').reverse().join('.') + '.in-addr.arpa';
}

export function reverseIPv6(ip: string): string {
  const groups = expandIPv6(ip);
  if (!groups) throw new Error('Invalid IPv6 address');
  const expanded = groups.map((g) => g.toString(16).padStart(4, '0')).join('');
  // Reverse nibble-by-nibble, dot-separated, append ip6.arpa
  return expanded.split('').reverse().join('.') + '.ip6.arpa';
}

export function isIPv4(ip: string): boolean {
  return ipv4ToInt(ip) !== null;
}

export function isIPv6(ip: string): boolean {
  return expandIPv6(ip) !== null;
}

/** A null result means unavailable. An empty string means no PTR answer. */
export async function lookupPtrBatch(ips: string[], signal?: AbortSignal, endpoint: DnsEndpoint = 'cloudflare') {
  const result: Record<string, string | null> = {};
  const lookups = [...new Set(ips)].map(async (ip) => {
    const reversed = isIPv4(ip)
      ? reverseIPv4(ip)
      : isIPv6(ip)
        ? reverseIPv6(ip)
        : null;
    if (!reversed) {
      result[ip] = '';
      return;
    }
    try {
      const ptr = await queryDns(reversed, ['PTR'], undefined, endpoint, signal);
      result[ip] = ptr.PTR.map(record => record.data).join(', ');
    } catch {
      signal?.throwIfAborted();
      result[ip] = null;
    }
  });
  await Promise.all(lookups);
  return result;
}
