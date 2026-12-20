import type { SubdomainResult, CertInfo } from './types';
import { CT_MAX_BYTES, fetchJson, isAbortOrTimeout } from './fetch-utils';
import { UpstreamError } from './upstream-errors';
import { toAsciiDomain } from './domain-parser';

interface CrtShEntry {
  id: string | number;
  issuer_name: string;
  not_before: string;
  not_after: string;
  name_value?: string;
  common_name?: string;
}

/** CertSpotter issuance, with `expand=dns_names&expand=issuer` applied. */
interface CertSpotterEntry {
  id: string;
  not_before: string;
  not_after: string;
  dns_names?: string[];
  issuer?: { friendly_name?: string };
}

/** Normalized shape both sources reduce to. */
type CtRecords = { source: SubdomainResult['source']; rows: CtRecord[] };
interface CtRecord {
  id: string;
  issuer: string;
  notBefore: string;
  notAfter: string;
  names: string[];
}

/**
 * How to use CertSpotter alongside crt.sh. CertSpotter's unauthenticated tier
 * is rate-limited PER IP, so the right mode depends on whose IP the request
 * leaves from:
 *
 *  - `race`: give crt.sh a head start, then take the first success. For the extension,
 *                 where each request comes from the end user's own IP and so
 *                 every user has their own quota. Best latency.
 *  - `fallback`, only query CertSpotter after crt.sh has already failed. For
 *                 the site, where every request shares a few Cloudflare egress
 *                 IPs: usage is then proportional to crt.sh's failure rate
 *                 rather than to total traffic, and if we do get throttled we
 *                 are no worse off than crt.sh failing alone.
 *  - `off`, crt.sh only.
 */
export type CertSpotterMode = 'race' | 'fallback' | 'off';

export interface SubdomainOptions {
  signal?: AbortSignal;
  certSpotter?: CertSpotterMode;
  /**
   * Optional CertSpotter (SSLMate) API key. The free unauthenticated tier is
   * a small per-IP budget that a handful of lookups can exhaust; a key lifts
   * that. Supplied by the user and stored on their own device, never bundled.
   */
  certSpotterKey?: string;
}

async function fetchCrtSh(domain: string, timeoutMs: number, signal?: AbortSignal): Promise<CtRecords> {
  // The wildcard form (%.domain) is what returns SUBDOMAINS. The plain
  // `q=domain` form only matches that exact name, so it is not a usable
  // fallback here even though it is faster.
  const url = `https://crt.sh/?q=%25.${encodeURIComponent(domain)}&output=json&exclude=expired`;

  try {
    const { response, data } = await fetchJson(url, {
      headers: { 'Accept': 'application/json' },
      signal
    }, timeoutMs, CT_MAX_BYTES);

    // Carry the status on the error so it can be explained precisely rather
    // than reduced to "CT log query failed (502)".
    if (!response.ok) {
      throw new UpstreamError(`crt.sh returned HTTP ${response.status}`, {
        status: response.status,
        service: 'crt.sh'
      });
    }

    // crt.sh flaps: a 200 can carry an HTML or empty body. Validate the shape
    // so the user sees a retryable message instead of a JSON-parse stack.
    if (!Array.isArray(data)) {
      throw new UpstreamError('crt.sh returned a malformed response body', { service: 'crt.sh' });
    }

    const rows = (data as CrtShEntry[]).map((c) => ({
      id: String(c.id),
      issuer: c.issuer_name ?? '',
      notBefore: c.not_before,
      notAfter: c.not_after,
      names: (c.name_value ?? '').split('\n')
    }));
    return { rows, source: 'crt.sh' };
  } catch (err) {
    if (err instanceof SyntaxError) {
      throw new UpstreamError('crt.sh returned a malformed response body', { service: 'crt.sh' });
    }
    if (isAbortOrTimeout(err)) {
      throw new UpstreamError('crt.sh request timed out', { service: 'crt.sh' });
    }
    throw err;
  }
}

async function fetchCertSpotter(
  domain: string,
  timeoutMs: number,
  signal?: AbortSignal,
  apiKey?: string
): Promise<CtRecords> {
  const url =
    `https://api.certspotter.com/v1/issuances?domain=${encodeURIComponent(domain)}` +
    '&include_subdomains=true&expand=dns_names&expand=issuer';

  try {
    const { response, data } = await fetchJson(url, {
      headers: {
        'Accept': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
      },
      redirect: 'manual',
      signal
    }, timeoutMs, CT_MAX_BYTES);

    // 429 is the unauthenticated hourly cap. Treat as a normal failure so the
    // crt.sh result still wins the race.
    if (!response.ok) {
      throw new UpstreamError(`CertSpotter returned HTTP ${response.status}`, {
        status: response.status,
        service: 'CertSpotter'
      });
    }
    if (!Array.isArray(data)) throw new Error('CertSpotter returned an invalid response.');

    const rows = (data as CertSpotterEntry[]).map((c) => ({
      id: String(c.id),
      issuer: c.issuer?.friendly_name ?? '',
      notBefore: c.not_before,
      notAfter: c.not_after,
      names: c.dns_names ?? []
    }));
    return { rows, source: 'CertSpotter' };
  } catch (err) {
    if (isAbortOrTimeout(err)) throw new UpstreamError('CertSpotter request timed out', { service: 'CertSpotter' });
    throw err;
  }
}

/** Start the backup after 2.5 seconds or on the first failure, whichever comes first. */
async function raceSources(domain: string, timeoutMs: number, options: SubdomainOptions) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const { signal, certSpotterKey } = options;
  signal?.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  const primary = fetchCrtSh(domain, timeoutMs, controller.signal);
  let cancelDelay: () => void = () => {};
  try {
    const delay = new Promise<undefined>(resolve => {
      const timer = setTimeout(resolve, 2500);
      cancelDelay = () => clearTimeout(timer);
    });
    const fast = await Promise.race([primary.catch(() => undefined), delay]);
    if (fast) return fast;
    signal?.throwIfAborted();
    const backup = fetchCertSpotter(domain, timeoutMs, controller.signal, certSpotterKey);
    return await Promise.any([primary, backup]);
  } catch (err) {
    if (!(err instanceof AggregateError)) throw err;
    const [first, second] = err.errors;
    if (first instanceof UpstreamError) {
      first.note = second instanceof UpstreamError && second.status === 429
        ? 'The backup source (CertSpotter) is also rate-limited right now. Try again in a few minutes.'
        : 'The backup source (CertSpotter) failed as well.';
    }
    throw first;
  } finally {
    cancelDelay();
    signal?.removeEventListener('abort', cancel);
    cancel();
  }
}

/** Discover unique, sorted subdomains with one retry after a transient failure. */
export async function discoverSubdomains(
  domain: string,
  options: SubdomainOptions = {}
): Promise<SubdomainResult> {
  const { signal, certSpotter = 'off', certSpotterKey } = options;
  const asciiDomain = toAsciiDomain(domain).toLowerCase();

  const attempt = (timeoutMs: number) => certSpotter === 'race'
    ? raceSources(asciiDomain, timeoutMs, options)
    : fetchCrtSh(asciiDomain, timeoutMs, signal);

  let data: CtRecords;
  try {
    data = await attempt(12_000);
  } catch (firstErr) {
    if (signal?.aborted) throw firstErr;

    // Rescue path: crt.sh is down or overloaded. Try CertSpotter before
    // spending another slow round on the service that just failed.
    if (certSpotter === 'fallback') {
      try {
        data = await fetchCertSpotter(asciiDomain, 10_000, signal, certSpotterKey);
        return toResult(data, asciiDomain);
      } catch {
        /* fall through to the crt.sh retry */
      }
    }

    if (firstErr instanceof RangeError) throw firstErr;
    signal?.throwIfAborted();
    await new Promise(resolve => setTimeout(resolve, 800));
    signal?.throwIfAborted();
    try {
      data = await attempt(10_000);
    } catch {
      // Surface the original error, it's the more informative one.
      throw firstErr;
    }
  }

  return toResult(data, asciiDomain);
}

/** Reduce CT records to the deduplicated, sorted subdomain list. */
function toResult({ rows, source }: CtRecords, asciiDomain: string): SubdomainResult {
  const wildcards = new Set<string>();
  const subdomainSet = new Set<string>();
  const certificates: CertInfo[] = [];

  for (const cert of rows) {
    for (const name of cert.names) {
      const clean = name.trim().toLowerCase().replace(/\.$/, '');
      if (clean && clean !== asciiDomain && clean.endsWith(`.${asciiDomain}`)) {
        if (clean.startsWith('*.')) wildcards.add(clean);
        else if (!clean.includes('*')) subdomainSet.add(clean);
      }
    }

    if (certificates.length < 20) {
      certificates.push({
        id: cert.id,
        issuer: cert.issuer,
        notBefore: cert.notBefore,
        notAfter: cert.notAfter,
        commonName: cert.names[0] ?? ''
      });
    }
  }

  const subdomains = Array.from(subdomainSet).sort();

  return {
    source,
    wildcards: [...wildcards].sort(),
    subdomains,
    total: subdomains.length,
    certificates
  };
}
