import type { DnsEndpoint } from './types';
import { queryDns } from './dns-query';

/**
 * CAA issuer identifiers mapped to the strings that appear in CT issuer
 * names. Matching is intentionally loose: CT issuer strings are free-form
 * (e.g. "C=US, O=Let's Encrypt, CN=R3") and vary by intermediate.
 */
const CA_IDENTIFIERS: Array<{ caa: string; match: RegExp; name: string }> = [
  { caa: 'letsencrypt.org', match: /let'?s encrypt/i, name: "Let's Encrypt" },
  { caa: 'pki.goog', match: /google trust services|\bGTS\b/i, name: 'Google Trust Services' },
  { caa: 'digicert.com', match: /digicert/i, name: 'DigiCert' },
  { caa: 'sectigo.com', match: /sectigo|comodo/i, name: 'Sectigo' },
  { caa: 'globalsign.com', match: /globalsign/i, name: 'GlobalSign' },
  { caa: 'amazon.com', match: /amazon/i, name: 'Amazon' },
  { caa: 'amazontrust.com', match: /amazon/i, name: 'Amazon Trust' },
  { caa: 'awstrust.com', match: /amazon/i, name: 'Amazon Trust' },
  { caa: 'godaddy.com', match: /go ?daddy|starfield/i, name: 'GoDaddy' },
  { caa: 'entrust.net', match: /entrust/i, name: 'Entrust' },
  { caa: 'buypass.com', match: /buypass/i, name: 'Buypass' },
  { caa: 'zerossl.com', match: /zerossl/i, name: 'ZeroSSL' },
  { caa: 'certainly.com', match: /certainly/i, name: 'Certainly' },
  { caa: 'ssl.com', match: /ssl\.com/i, name: 'SSL.com' },
  { caa: 'actalis.it', match: /actalis/i, name: 'Actalis' },
  { caa: 'apple.com', match: /apple/i, name: 'Apple' }
];

export type CaaVerdict = 'no-caa' | 'covered' | 'not-covered' | 'unknown-issuer' | 'forbids-all';

export interface CaaIssuerCheck {
  verdict: CaaVerdict;
  /** `issue` / `issuewild` values found in the CAA records. */
  allowed: string[];
  /** The CA we matched from the certificate's issuer string, if recognized. */
  detectedCa: string | null;
  rawIssuer: string | null;
  explanation: string;
}

/**
 * Extract tag and value from a CAA record's rdata.
 *
 * Resolvers disagree on how they serialize CAA over DoH JSON:
 *
 *   - Google returns presentation format:  `0 issue "letsencrypt.org"`
 *   - Cloudflare returns RFC 3597 generic format for record types it doesn't
 *     render:  `\# 19 00 05 69 73 73 75 65 63 6f 6d 6f 64 6f 63 61 2e 63 6f 6d`
 *, a length followed by hex octets: flags(1) tagLength(1) tag value.
 *
 * We must handle both, or this check silently reports "no CAA records" for
 * every user on the default resolver.
 */
export function parseCaaValue(record: string): { tag: string; value: string } | null {
  const raw = record.trim();

  // RFC 3597 generic (hex) form.
  if (raw.startsWith('\\#')) {
    const tokens = raw.slice(2).trim().split(/\s+/);
    // First token is the rdata length; the rest are hex octets.
    const hex = tokens.slice(1).join('');
    if (!/^(?:[0-9A-Fa-f]{2})+$/.test(hex) || hex.length !== Number(tokens[0]) * 2) return null;
    const octets = hex.match(/../g)!;
    const bytes = octets.map((h) => parseInt(h, 16));

    const tagLen = bytes[1];
    if (tagLen <= 0 || bytes.length < 2 + tagLen) return null;
    const decode = (arr: number[]) => arr.map((b) => String.fromCharCode(b)).join('');
    const tag = decode(bytes.slice(2, 2 + tagLen)).toLowerCase();
    const value = decode(bytes.slice(2 + tagLen)).trim().toLowerCase();
    return { tag, value };
  }

  // Presentation form: <flags> <tag> "<value>"
  const m = raw.match(/^\s*(\d+)\s+(\w+)\s+"?([^"]*)"?\s*$/);
  if (!m) return null;
  return { tag: m[2].toLowerCase(), value: m[3].trim().toLowerCase() };
}


export interface CaaPolicy {
  owner: string | null;
  records: string[];
  issue: string[];
  issuewild: string[];
  warning?: string;
}

export function caaPolicy(owner: string | null, records: string[]): CaaPolicy {
  const issue: string[] = [];
  const wild: string[] = [];
  let warning: string | undefined;
  for (const raw of records) {
    const parsed = parseCaaValue(raw);
    if (!parsed) {
      warning = 'A CAA record could not be parsed. Check the raw data.';
      continue;
    }
    const { tag, value } = parsed;
    if (tag === 'issue' || tag === 'issuewild') {
      const ca = value.split(';')[0].trim() || ';';
      const list = tag === 'issue' ? issue : wild;
      if (!list.includes(ca)) list.push(ca);
    } else if (tag !== 'iodef') {
      const fields = raw.trim().split(/\s+/);
      const flags = fields[0] === '\\#' ? parseInt(fields[2].slice(0, 2), 16) : Number(fields[0]);
      if (flags & 128) warning = 'Unknown critical CAA tag. Issuers that do not recognize it must refuse issuance.';
    }
  }
  // A denial alongside an explicit authorization does not override that authorization.
  const issuers = (values: string[]) => values.length > 1 ? values.filter(v => v !== ';') : values;
  return { owner, records, issue: issuers(issue), issuewild: issuers(wild.length ? wild : issue), warning };
}

// RFC 8659: the nearest nonempty CAA answer wins, even if it only contains iodef.
export async function lookupCaaPolicy(
  domain: string, exact: string[], endpoint: DnsEndpoint, signal?: AbortSignal, force = false
): Promise<CaaPolicy> {
  const labels = domain.replace(/\.$/, '').split('.');
  if (exact.length) return caaPolicy(domain, exact);
  for (let i = 1; i < labels.length; i++) {
    if (i > 10) throw new Error('CAA parent search limit reached.');
    const name = labels.slice(i).join('.');
    const { CAA } = await queryDns(name, ['CAA'], undefined, endpoint, signal, force);
    if (CAA.length) return caaPolicy(CAA[0].owner || name, CAA.map(r => r.data));
  }
  return caaPolicy(null, []);
}

/** Estimate a name match only. CT cannot establish which certificate a server presents. */
export function checkCaaAgainstIssuer(
  caaRecords: string[], certIssuer: string | null | undefined, wildcard = false
): CaaIssuerCheck {
  const policy = caaPolicy(null, caaRecords);
  const allowed = wildcard ? policy.issuewild : policy.issue;
  const rawIssuer = certIssuer?.trim() || null;
  const base = { rawIssuer, allowed, detectedCa: null };
  if (policy.warning) return { ...base, verdict: 'unknown-issuer', explanation: policy.warning };
  if (!allowed.length) return {
    ...base, verdict: 'no-caa', explanation: 'No CAA issuer restriction was found for this certificate type.'
  };
  if (allowed[0] === ';') return {
    ...base, verdict: 'forbids-all', explanation: 'CAA explicitly forbids issuance for this certificate type.'
  };
  const matches = CA_IDENTIFIERS.filter(c => rawIssuer && c.match.test(rawIssuer));
  if (!matches.length) return {
    ...base, verdict: 'unknown-issuer', explanation: 'Could not match the logged issuer to a known CAA identifier.'
  };
  const detectedCa = matches[0].name;
  const covered = matches.some(c => allowed.includes(c.caa));
  return {
    ...base, detectedCa, verdict: covered ? 'covered' : 'not-covered',
    explanation: covered
      ? detectedCa + ' matches a listed CAA identifier. Additional issuer parameters may apply.'
      : detectedCa + ' does not match the listed identifiers. Check the issuer before renewals.'
  };
}

export function describeIssuers(values: string[]) {
  if (!values.length) return 'No issuer restriction';
  return values[0] === ';' ? 'Issuance prohibited' : values.join(', ');
}
