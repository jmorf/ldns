import type { DmarcLookup, EmailData, DnsRecordResult, DnsEndpoint } from './types';
import { queryDns, queryDnsDetailed } from './dns-query';
import { dmarcRequest, isSpfRecord, parseSPFRecord, parseDMARCRecord } from './parsers';
import { EMAIL_PROVIDERS } from './constants';
import { toAsciiDomain } from './domain-parser';

export function mxStatus(records: DnsRecordResult[]) {
  if (!records.length) return 'implicit';
  if (!records.some(r => /^\d+\s+\.$/.test(r.data.trim()))) return 'explicit';
  return records.length === 1 && /^0\s+\.$/.test(records[0].data.trim()) ? 'null' : 'conflict';
}

export const mxExplanation = {
  implicit: 'No MX record. Senders may try the domain’s A or AAAA addresses directly.',
  null: 'Null MX. This domain explicitly declines incoming mail.',
  conflict: 'Invalid MX configuration. A null MX must be the only record and have priority zero.',
  explicit: 'MX records list delivery targets. Server availability was not tested.'
};

/** RFC 9989 section 4.10. Query the exact name and at most seven ancestors. */
export async function queryDmarc(
  domain: string, endpoint: DnsEndpoint = 'cloudflare', signal?: AbortSignal, force = false
): Promise<DmarcLookup> {
  const labels = toAsciiDomain(domain).split('.');
  const dmarcConflicts: string[] = [];
  let selected: DmarcLookup = { dmarc: [], dmarcAnalysis: null, dmarcConflicts };
  for (let n = labels.length; n > 0; n = Math.min(n - 1, 7)) {
    const source = labels.slice(-n).join('.');
    const { TXT } = await queryDns(source, ['TXT'], '_dmarc', endpoint, signal, force);
    const records = TXT.filter(r => /^[vV]\s*=\s*DMARC1\s*(?:;|$)/.test(r.data.trim()));
    if (records.length > 1) {
      dmarcConflicts.push(source);
      if (n === labels.length) selected.dmarc = records;
      continue;
    }
    if (!records.length) continue;
    const analysis = parseDMARCRecord(records[0].data);
    const psd = analysis.tags.psd?.toLowerCase();
    // A PSD marks the domain immediately below it as the organizational domain.
    if (psd === 'y' && selected.dmarcSource === labels.slice(-n - 1).join('.')) break;
    selected = { dmarc: records, dmarcSource: source, dmarcAnalysis: analysis, dmarcConflicts };
    if (n === labels.length || psd === 'n' || psd === 'y') break;
  }
  return selected;
}

export async function queryEmailRecords(
  domain: string, endpoint: DnsEndpoint = 'cloudflare', signal?: AbortSignal
): Promise<EmailData> {
  const records = async (type: string, prefix?: string) =>
    (await queryDns(domain, [type], prefix, endpoint, signal))[type];
  const results = await Promise.allSettled([
    queryDnsDetailed(domain, ['MX'], undefined, endpoint, signal), records('TXT'), queryDmarc(domain, endpoint, signal),
    records('TXT', '_mta-sts'), records('TXT', '_smtp._tls'),
    records('TXT', 'default._bimi'), records('TXT', 'selector1._bimi')
  ]);
  signal?.throwIfAborted();
  if (results.every(r => r.status === 'rejected')) throw new Error('Email DNS lookups failed');
  const unavailable: string[] = [];
  function read<T>(r: PromiseSettledResult<T>, label: string, fallback: T): T {
    if (r.status === 'fulfilled') return r.value;
    unavailable.push(label);
    return fallback;
  }

  const mx = results[0].status === 'fulfilled' ? results[0].value.records.MX : [];
  const nonexistent = results[0].status === 'fulfilled' && results[0].value.issues.MX?.status === 'nxdomain';
  if (results[0].status === 'rejected') unavailable.push('MX');
  const txt = read(results[1], 'SPF', []);
  const dmarc = read<DmarcLookup>(results[2], 'DMARC', { dmarc: [], dmarcAnalysis: null, dmarcConflicts: [] });
  const mtaSts = read(results[3], 'MTA-STS', []).filter(r => /^v=stsv1\s*(?:;|$)/i.test(r.data));
  const tlsRpt = read(results[4], 'TLS-RPT', []).filter(r => /^v=TLSRPTv1\s*(?:;|$)/i.test(r.data));
  const bimi = [...read(results[5], 'BIMI default', []), ...read(results[6], 'BIMI selector1', [])]
    .filter(r => /^v=bimi1\s*(?:;|$)/i.test(r.data));
  const spf = txt.filter(r => isSpfRecord(r.data));
  const isEmailEnabled = mxStatus(mx) === 'explicit';
  return {
    mx, nonexistent, txt, spf, ...dmarc, mtaSts, tlsRpt, bimi, unavailable, isEmailEnabled,
    provider: isEmailEnabled ? detectEmailProvider(mx) : '',
    spfAnalysis: spf.length === 1 ? parseSPFRecord(spf[0].data) : null
  };
}

function detectEmailProvider(records: DnsRecordResult[]): string {
  const hosts = records.map(r => r.data.split(/\s+/)[1]?.toLowerCase() ?? '');
  const names = Object.entries(EMAIL_PROVIDERS)
    .filter(([, suffixes]) => hosts.some(host => suffixes.some(suffix => host === suffix || host.endsWith('.' + suffix))))
    .map(([name]) => name);
  if (hosts.some(host => /^inbound-smtp\.[a-z0-9-]+\.amazonaws\.com$/.test(host))) names.push('Amazon SES');
  return names.join(' + ') || 'Custom / Other';
}

export function inheritedDmarc(domain: string, lookup: DmarcLookup) {
  return !!lookup.dmarcSource && lookup.dmarcSource !== toAsciiDomain(domain);
}

/** Describe DNS evidence, without implying that a test message was sent. */
export function emailSummary(domain: string, data: EmailData) {
  const mx = mxStatus(data.mx);
  const spf = data.spfAnalysis?.policy;
  const dmarc = data.dmarcAnalysis;
  const request = dmarc && dmarcRequest(dmarc, inheritedDmarc(domain, data), data.nonexistent);
  const spfNames: Record<string, string> = {
    fail: 'Hard fail', softfail: 'Soft fail', neutral: 'Neutral', pass: 'Allows anyone', redirect: 'Redirect'
  };
  const stat = (label: string, value: string, tone?: 'warn' | 'bad') => {
    if (data.unavailable.includes(label)) return { label, value: 'Unavailable', tone: 'warn' as const };
    return { label, value, tone };
  };
  return [
    stat('MX', data.nonexistent ? 'No domain' : { explicit: 'Published', null: 'Declines mail', conflict: 'Conflict', implicit: 'No MX' }[mx],
      mx === 'conflict' ? 'bad' : undefined),
    data.spf.length > 1 ? stat('SPF', 'Conflict', 'bad')
      : stat('SPF', spf ? spfNames[spf] : 'None found', spf === 'pass' ? 'bad' : undefined),
    data.dmarcConflicts.length && !dmarc ? stat('DMARC', 'Conflict', 'bad')
      : stat('DMARC', !dmarc ? 'None found' : dmarc.issues.length ? 'Invalid'
        : dmarc.testing ? 'Testing' : request === 'none' ? 'Monitoring' : request!,
        dmarc?.issues.length ? 'bad' : dmarc?.testing || request === 'none' ? 'warn' : undefined)
  ];
}

export function tlsRptSummary(records: DnsRecordResult[]) {
  if (!records.length) return 'No TLS reporting record found.';
  if (records.length > 1) return 'Conflicting TLS reporting records.';
  const destinations = records[0].data.match(/;\s*rua\s*=\s*([^;]+)/i)?.[1]?.trim();
  return destinations ? `TLS reports requested at ${destinations}` : 'Missing report destination (rua).';
}
