import type { DnsData, DnsRecordResult, DnsResponse, DnsEndpoint } from './types';
import { DNS_ENDPOINTS, DEFAULT_RECORD_TYPES } from './constants';
import { fetchJson } from './fetch-utils';
import { toAsciiDomain } from './domain-parser';

const DNS_TIMEOUT_MS = 10_000;

/**
 * Normalize a TXT record value from DoH JSON.
 *
 * Records longer than 255 bytes arrive as multiple quoted strings,
 * Cloudflare and DNS.SB return them as `"chunk1" "chunk2"` while Google
 * pre-joins them. RFC 7208 §3.3 requires concatenation with no separator,
 * so join the chunks and strip the outer quotes; otherwise long SPF records
 * and 2048-bit DKIM keys are garbled with quote litter mid-value.
 */
function normalizeTxt(data: string): string {
  const t = data.trim();
  if (!t.startsWith('"') || !t.endsWith('"')) return data;
  return t.slice(1, -1).replace(/\\(["\\])|"\s+"/g, (_, escaped) => escaped ?? '');
}

export interface DnsIssue {
  status: 'unavailable' | 'nxdomain';
  message: string;
}

export interface DnsObservation {
  records: DnsData;
  issues: Record<string, DnsIssue>;
}

function diagnostic(data: DnsResponse): string {
  const reasons: Record<number, string> = {
    1: 'Invalid DNS request', 2: 'Resolver failure (SERVFAIL)', 4: 'Unsupported query', 5: 'Query refused'
  };
  const reason = data.TC ? 'Truncated DNS response' : reasons[data.Status] ?? 'Incomplete DNS answer';
  const comments = Array.isArray(data.Comment) ? data.Comment : [data.Comment];
  const detail = comments.filter(v => typeof v === 'string').join(' ').trim().slice(0, 240);
  return detail ? reason + '. ' + detail : reason;
}

// Share only identical requests in the same lookup. Refresh always goes to the resolver.
const pending = new WeakMap<AbortSignal, Map<string, Promise<DnsResponse>>>();

async function readAnswer(url: string, signal?: AbortSignal, force = false): Promise<DnsResponse> {
  const { response, data } = await fetchJson<DnsResponse>(
    url, { headers: { Accept: 'application/dns-json' }, signal, ...(force && { cache: 'no-store' as const }) }, DNS_TIMEOUT_MS
  );
  if (!response.ok || !data) throw new Error(`DNS request failed (HTTP ${response.status})`);
  if (data.TC || (data.Status !== 0 && data.Status !== 3)) throw new Error(diagnostic(data));
  if (data.Answer && (!Array.isArray(data.Answer) || data.Answer.some(r =>
    !r || typeof r.data !== 'string' || !Number.isInteger(r.type) || (r.name != null && typeof r.name !== 'string')
  ))) throw new Error('Unreadable DNS answer');
  return data;
}

function queryType(url: string, signal?: AbortSignal, force = false) {
  if (!signal || force) return readAnswer(url, signal, force);
  let active = pending.get(signal);
  if (!active) {
    active = new Map();
    pending.set(signal, active);
  }
  const existing = active.get(url);
  if (existing) return existing;
  const promise = readAnswer(url, signal).finally(() => active.delete(url));
  active.set(url, promise);
  return promise;
}

function displayData(type: number, value: string) {
  if (type === 16) return normalizeTxt(value);
  if (type === 15 && /^\d+\s+\.$/.test(value)) return value;
  return [2, 5, 12, 15, 33].includes(type) ? value.replace(/\.$/, '') : value;
}

export async function queryDnsDetailed(
  domain: string,
  recordTypes: string[] = DEFAULT_RECORD_TYPES,
  subdomain?: string,
  endpoint: DnsEndpoint = 'cloudflare',
  signal?: AbortSignal,
  force = false
): Promise<DnsObservation> {
  const asciiDomain = toAsciiDomain(domain);
  const queryDomain = subdomain ? `${subdomain}.${asciiDomain}` : asciiDomain;
  signal?.throwIfAborted();
  const types = [...new Set(recordTypes)];
  const results = await Promise.allSettled(types.map(type => {
    const url = new URL(DNS_ENDPOINTS[endpoint].url);
    url.searchParams.set('name', queryDomain);
    url.searchParams.set('type', type);
    return queryType(url.href, signal, force);
  }));
  signal?.throwIfAborted();
  if (results.length && results.every(result => result.status === 'rejected')) {
    throw new Error(`DNS lookup failed with ${DNS_ENDPOINTS[endpoint].name} (${results[0].reason?.message})`);
  }

  const records: DnsData = Object.fromEntries(types.map(type => [type, []]));
  const issues: Record<string, DnsIssue> = {};
  const aliases = new Map<string, DnsRecordResult>();
  results.forEach((result, i) => {
    const type = types[i];
    if (result.status === 'rejected') {
      issues[type] = { status: 'unavailable', message: result.reason?.message || 'Resolver unavailable' };
      return;
    }
    const { Status, Answer } = result.value;
    const expected = getRecordTypeNumber(type);
    for (const record of Answer ?? []) {
      if (record.type !== 5 && (Status === 3 || record.type !== expected)) continue;
      const data = displayData(record.type, record.data);
      const value: DnsRecordResult = { data, ttl: record.TTL, type: record.type };
      if (record.name) value.owner = record.name === '.' ? '.' : record.name.replace(/\.$/, '').toLowerCase();
      if (record.type === 5) {
        const key = JSON.stringify([value.owner, data.toLowerCase()]);
        const prior = aliases.get(key);
        if (!prior || value.ttl < prior.ttl) aliases.set(key, value);
      } else {
        records[type].push(value);
      }
    }
    if (Status === 3) {
      const target = Answer?.filter(r => r.type === 5).at(-1)?.data || queryDomain;
      issues[type] = { status: 'nxdomain', message: `${target} does not exist (NXDOMAIN)` };
    }
  });
  if (aliases.size) records.CNAME = [...aliases.values()];
  return { records, issues };
}

/** Consumers displaying multiple types use queryDnsDetailed to retain per-type failures. */
export async function queryDns(...args: Parameters<typeof queryDnsDetailed>): Promise<DnsData> {
  return (await queryDnsDetailed(...args)).records;
}

/** DNS record type mappings */
const DNS_TYPE_MAP: Record<string, number> = {
  'A': 1,
  'NS': 2,
  'CNAME': 5,
  'SOA': 6,
  'PTR': 12,
  'MX': 15,
  'TXT': 16,
  'AAAA': 28,
  'SRV': 33,
  'DS': 43,
  'RRSIG': 46,
  'NSEC': 47,
  'DNSKEY': 48,
  'TLSA': 52,
  'HTTPS': 65,
  'CAA': 257
};

/**
 * Get the DNS record type number from its name
 */
export function getRecordTypeNumber(typeName: string): number {
  return DNS_TYPE_MAP[typeName.toUpperCase()] || 0;
}

// Some resolvers return the generic RFC 3597 hex form for type 65.
function httpsFromHex(raw: string): string {
  const [, length, ...parts] = raw.split(/\s+/);
  const hex = parts.join('');
  if (hex.length > 131070 || hex.length !== Number(length) * 2 || !/^[a-f0-9]+$/i.test(hex)) return '';
  const data = hex.match(/../g)?.map(b => parseInt(b, 16)) ?? [];
  const uint16 = (offset: number) => data[offset] * 256 + data[offset + 1];
  const labels: string[] = [];
  let pos = 2;
  while (data[pos]) {
    const size = data[pos++];
    if (size > 63 || pos + size >= data.length) return '';
    const label = String.fromCharCode(...data.slice(pos, pos + size));
    if (!/^[\w-]+$/.test(label)) return '';
    labels.push(label);
    pos += size;
  }
  if (data[pos++] !== 0) return '';
  const hints = [uint16(0), labels.join('.') || '.'];
  while (pos < data.length) {
    const key = uint16(pos);
    const end = pos + 4 + uint16(pos + 2);
    if (!(end <= data.length)) return '';
    pos += 4;
    if (key === 1) {
      const protocols = [];
      while (pos < end) {
        const size = data[pos++];
        if (!size || pos + size > end) return '';
        const protocol = String.fromCharCode(...data.slice(pos, pos + size));
        if (protocol === 'h2' || protocol === 'h3') protocols.push(protocol);
        pos += size;
      }
      hints.push('alpn=' + protocols.join(','));
    }
    if (key === 5 && pos < end) hints.push('ech=present');
    pos = end;
  }
  return hints.join(' ');
}

/** Explain advertised HTTPS service hints without assuming a successful connection. */
export function describeHttps(data: string): string {
  if (data.startsWith('\\#')) data = httpsFromHex(data);
  const match = data.match(/^(\d+)\s+(\S+)(.*)$/);
  if (!match) return '';
  const [, priority, target, params] = match;
  const hints: string[] = [];
  if (target !== '.') hints.push((priority === '0' ? 'Alias ' : 'Target ') + target);
  const alpn = params.match(/\salpn="?([^"\s]+)"?/i)?.[1].split(',') ?? [];
  if (alpn.includes('h3')) hints.push('HTTP/3 advertised');
  if (alpn.includes('h2')) hints.push('HTTP/2 advertised');
  if (/\sech=\S+/i.test(params)) hints.push('ECH advertised');
  return hints.join(' · ');
}
