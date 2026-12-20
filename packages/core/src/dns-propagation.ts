import type { DnsData, DnsEndpoint, DnsRecordResult, PropagationResult, ProviderLatency } from './types';
import { queryDnsDetailed, type DnsIssue } from './dns-query';
import { DEFAULT_RECORD_TYPES } from './constants';
import { expandIPv6 } from './ip';

export const ALL_ENDPOINTS: DnsEndpoint[] = ['cloudflare', 'google', 'dns-sb'];

export interface PropagationData {
  results: PropagationResult;
  issues: Record<DnsEndpoint, Record<string, DnsIssue>>;
  latencies: ProviderLatency[];
  unreachable: DnsEndpoint[];
}

export async function queryAllProviders(
  domain: string,
  recordTypes: string[] = DEFAULT_RECORD_TYPES,
  signal?: AbortSignal,
  force = false
): Promise<PropagationData> {
  const results = {} as PropagationResult;
  const issues = {} as PropagationData['issues'];
  const latencies = await Promise.all(ALL_ENDPOINTS.map(async endpoint => {
    const start = performance.now();
    try {
      const answer = await queryDnsDetailed(domain, recordTypes, undefined, endpoint, signal, force);
      results[endpoint] = answer.records;
      issues[endpoint] = answer.issues;
      return { endpoint, ms: Math.round(performance.now() - start) };
    } catch {
      signal?.throwIfAborted();
      results[endpoint] = {};
      issues[endpoint] = {};
      return { endpoint, ms: null };
    }
  }));
  const unreachable = latencies.filter(item => item.ms === null).map(item => item.endpoint);
  return { results, issues, latencies, unreachable };
}

export interface DnsChange { type: string; data: string; owner?: string }

// Compare RRsets, ignoring TTL countdowns and order. TXT bytes remain case-sensitive.
function key(type: string, record: DnsRecordResult) {
  let value = record.data;
  if (type === 'AAAA') value = expandIPv6(value)?.join(':') ?? value;
  if (['NS', 'CNAME', 'PTR', 'SOA', 'MX', 'SRV'].includes(type)) {
    value = value.trim().replace(/\.(?=\s|$)/g, '').replace(/\s+/g, ' ').toLowerCase();
  }
  return JSON.stringify([record.owner?.toLowerCase().replace(/\.$/, ''), value]);
}

export function diffDns(previous: DnsData, current: DnsData, issues: Record<string, DnsIssue> = {}) {
  const added: DnsChange[] = [];
  const removed: DnsChange[] = [];
  for (const type of Object.keys(current)) {
    if (!previous[type] || issues[type]?.status === 'unavailable') continue;
    const before = new Map(previous[type].map(r => [key(type, r), r]));
    const after = new Map(current[type].map(r => [key(type, r), r]));
    for (const [k, r] of after) if (!before.has(k)) added.push({ type, owner: r.owner, data: r.data });
    for (const [k, r] of before) if (!after.has(k)) removed.push({ type, owner: r.owner, data: r.data });
  }
  return { added, removed };
}

export function compareDns(results: PropagationResult, issues: PropagationData['issues'], type: string) {
  const available = ALL_ENDPOINTS.filter(ep => {
    if (!Object.keys(results[ep]).length || issues[ep]?.[type]?.status === 'unavailable') return false;
    if (type === 'CNAME' && !results[ep].CNAME) {
      return !Object.values(issues[ep]).some(issue => issue.status === 'unavailable');
    }
    return true;
  });
  const sets = available.map(ep => {
    if (issues[ep]?.[type]?.status === 'nxdomain') return 'NXDOMAIN';
    return JSON.stringify([...new Set((results[ep][type] ?? []).map(r => key(type, r)))].sort());
  });
  const mismatch = new Set(sets).size > 1;
  const count = available.length;
  const missing = ALL_ENDPOINTS.length - count;
  const label = count < 2 ? 'Too few answers to compare' : mismatch ? 'Answers differ' : `${count} resolvers agree`;
  const summary = missing ? `${label}, ${missing} unavailable` : label;
  return { available, mismatch, summary };
}

/** Failed queries never erase an earlier observation or imply a deletion. */
export function dnsSnapshot(previous: DnsData | undefined, records: DnsData, issues: Record<string, DnsIssue>): DnsData {
  const next: DnsData = { ...records, CNAME: records.CNAME ?? [] };
  for (const [type, issue] of Object.entries(issues)) {
    if (issue.status !== 'unavailable') continue;
    delete next[type];
    if (!records.CNAME) delete next.CNAME;
  }
  return { ...previous, ...next };
}
