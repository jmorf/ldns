import { fetchJson } from './fetch-utils';
import { expandIPv6, ipv4ToInt, specialIpLabel } from './ip';

const explanations = {
  valid: 'Valid. A route origin authorization covers this ASN and prefix.',
  invalid_asn: 'Invalid ASN. The covering authorization names another origin.',
  invalid_length: 'Invalid length. The announced prefix is more specific than authorized.',
  unknown: 'No covering route origin authorization was found.'
};

/** Explicit user action only. Send the public network prefix and origin, never a domain. */
export async function checkRpki(asn: number, prefix: string, signal?: AbortSignal): Promise<string> {
  const [ip, length, ...extra] = prefix.split('/');
  const max = ipv4ToInt(ip) !== null ? 32 : expandIPv6(ip) ? 128 : 0;
  if (!Number.isInteger(asn) || asn <= 0 || asn > 4294967295 || !max || specialIpLabel(ip) ||
      extra.length || !/^\d{1,3}$/.test(length) || Number(length) > max) {
    throw new Error('Invalid network prefix or origin ASN');
  }
  const params = new URLSearchParams({ resource: String(asn), prefix });
  const { data } = await fetchJson<{ data?: { status?: keyof typeof explanations } }>(
    `https://stat.ripe.net/data/rpki-validation/data.json?${params}`,
    { signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' }, 8_000
  );
  const status = data?.data?.status;
  if (!status || !Object.hasOwn(explanations, status)) throw new Error('RIPEstat result unavailable');
  return explanations[status];
}
