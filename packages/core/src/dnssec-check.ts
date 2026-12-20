import type { DnsEndpoint } from './types';
import { DNS_ENDPOINTS } from './constants';
import { fetchJson } from './fetch-utils';
import { toAsciiDomain } from './domain-parser';

const DNSSEC_TIMEOUT_MS = 10_000;

export type DnssecStatus = 'secure' | 'insecure' | 'bogus' | 'nxdomain' | 'error';

export interface DnssecCheck {
  status: DnssecStatus;
  resolver: string;
  domain: string;
  /** The resolver validated this answer (AD flag). */
  authenticatedData: boolean;
  /** Validating query's RCODE, 0 = NOERROR, 2 = SERVFAIL. */
  validatedStatus: number;
  /** Non-validating (CD=1) query's RCODE. */
  uncheckedStatus: number;
  explanation: string;
}

interface DohJson {
  Status?: number;
  AD?: boolean;
  TC?: boolean;
}

async function queryFlags(
  endpointUrl: string,
  domain: string,
  cd: boolean,
  signal?: AbortSignal
): Promise<DohJson> {
  const url = new URL(endpointUrl);
  url.searchParams.set('name', domain);
  url.searchParams.set('type', 'A');
  // `do=1` asks for DNSSEC records so the resolver reports its validation
  // state; `cd=1` disables validation entirely.
  url.searchParams.set('do', '1');
  if (cd) url.searchParams.set('cd', '1');

  const { response: res, data } = await fetchJson<DohJson>(
    url.toString(),
    { headers: { Accept: 'application/dns-json' }, signal, cache: 'no-store' },
    DNSSEC_TIMEOUT_MS
  );
  if (!res.ok || !data) throw new Error(`DNSSEC probe failed (${res.status})`);
  return data;
}

/** Only repeat a failed validation, to distinguish it from a general resolver failure. */
export async function checkDnssec(
  domain: string,
  endpoint: DnsEndpoint = 'cloudflare',
  signal?: AbortSignal
): Promise<DnssecCheck> {
  // DNS.SB does not reliably support checking disabled on JSON queries.
  const { name: resolver, url } = DNS_ENDPOINTS[endpoint === 'google' ? 'google' : 'cloudflare'];
  const name = toAsciiDomain(domain);
  let validatedStatus = -1;
  let uncheckedStatus = -1;
  const result = (status: DnssecStatus, explanation: string, authenticatedData = false): DnssecCheck =>
    ({ domain: name, resolver, status, authenticatedData, validatedStatus, uncheckedStatus, explanation });

  try {
    const answer = await queryFlags(url, name, false, signal);
    validatedStatus = answer.Status ?? -1;
    if (answer.TC) return result('error', 'The resolver returned a truncated response.');
    const ad = answer.AD === true;
    if (validatedStatus === 3) {
      return result('nxdomain', ad
        ? 'The resolver authenticated a negative answer (NXDOMAIN).'
        : 'The resolver reported a missing name (NXDOMAIN).', ad);
    }
    if (validatedStatus === 0) {
      return ad
        ? result('secure', 'The resolver verified the DNSSEC chain for this answer.', true)
        : result('insecure', 'The resolver did not authenticate this answer.');
    }
    if (validatedStatus === 2) {
      const unchecked = await queryFlags(url, name, true, signal);
      uncheckedStatus = unchecked.Status ?? -1;
      if (!unchecked.TC && uncheckedStatus === 0) {
        return result('bogus', 'The resolver returned SERVFAIL with validation enabled and answered with validation disabled.');
      }
    }
    return result('error', 'The resolver could not determine DNSSEC status.');
  } catch {
    signal?.throwIfAborted();
    return result('error', 'DNSSEC check failed to complete.');
  }
}
