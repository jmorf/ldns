import { specialIpLabel } from './ip';
import { fetchJson } from './fetch-utils';
import { UpstreamError } from './upstream-errors';

const GEO_TIMEOUT_MS = 10_000;

// The provider limits requests by egress IP. Keep only a deadline per runtime.
let retryAt = 0;
function rateLimitError(retryAfter?: string | null) {
  const now = Date.now();
  if (retryAfter) {
    const until = /^\d+$/.test(retryAfter) ? now + Number(retryAfter) * 1000 : Date.parse(retryAfter);
    if (until > now) retryAt = Math.max(retryAt, Math.min(until, now + 3_600_000));
  }
  const wait = Math.ceil((retryAt - now) / 1000);
  return new UpstreamError('ipwho.is rate limit reached. Try again ' + (wait > 0 ? 'in ' + wait + ' seconds.' : 'later.'), {
    status: 429, service: 'ipwho.is'
  });
}

export interface GeoInfo {
  ip: string;
  country: string | null;
  countryCode: string | null;
  region: string | null;
  city: string | null;
  lat: number | null;
  lon: number | null;
  timezone: string | null;
  org: string | null;
  isp: string | null;
  asn: number | null;
}

interface IpwhoResponse {
  success: boolean;
  message?: string;
  country?: string;
  country_code?: string;
  region?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  timezone?: { id?: string };
  connection?: { org?: string; isp?: string; asn?: number };
}

/** Query only public IPs. Report quota limits separately from missing data. */
export async function lookupGeo(ip: string, signal?: AbortSignal): Promise<GeoInfo> {
  const label = specialIpLabel(ip);
  if (label) throw new Error(label);
  signal?.throwIfAborted();
  if (Date.now() < retryAt) throw rateLimitError();
  retryAt = 0;
  const { response, data } = await fetchJson<IpwhoResponse>(
    `https://ipwho.is/${encodeURIComponent(ip)}`,
    { signal },
    GEO_TIMEOUT_MS
  );

  if (!response.ok || !data) {
    if (response.status === 429) throw rateLimitError(response.headers?.get('Retry-After'));
    const message = `IP location lookup failed with HTTP ${response.status}`;
    throw new UpstreamError(message, {
      status: response.status,
      service: 'ipwho.is'
    });
  }

  if (!data.success) {
    // ipwho.is reports errors (reserved ranges, bad input) as 200 + flag
    throw new Error(data.message || 'IP location lookup failed');
  }

  return {
    ip,
    country: data.country ?? null,
    countryCode: data.country_code ?? null,
    region: data.region ?? null,
    city: data.city ?? null,
    lat: data.latitude ?? null,
    lon: data.longitude ?? null,
    timezone: data.timezone?.id ?? null,
    org: data.connection?.org ?? null,
    isp: data.connection?.isp ?? null,
    asn: data.connection?.asn ?? null
  };
}
