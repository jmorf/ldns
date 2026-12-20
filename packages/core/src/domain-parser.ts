import { parse } from 'tldts';

export interface ParsedDomain {
  input: string;
  tld: string;
  sld: string;
  subdomain: string;
  rootDomain: string;
  isValid: boolean;
}

const empty: ParsedDomain = { input: '', tld: '', sld: '', subdomain: '', rootDomain: '', isValid: false };

// Memoize, parse() is invoked many times per render via getters.
const cache = new Map<string, ParsedDomain>();
const MAX_CACHE = 100;

export function parseDomain(name: string): ParsedDomain {
  if (!name) return empty;
  const normalizedName = name.toLowerCase().trim();
  const cached = cache.get(normalizedName);
  if (cached) return cached;

  const result: ParsedDomain = { ...empty, input: name };
  const host = normalizedName.replace(/\.$/, '');
  let parsed = parse(host, { allowPrivateDomains: true });
  // A private suffix can itself be a registered host (e.g. github.io).
  if (parsed.isPrivate && !parsed.domain) parsed = parse(host);
  if (parsed.hostname === host && parsed.domain && (parsed.isIcann || parsed.isPrivate)) {
    result.isValid = true;
    result.tld = parsed.publicSuffix || '';
    result.sld = parsed.domainWithoutSuffix || '';
    result.subdomain = parsed.subdomain || '';
    result.rootDomain = parsed.domain;
  }

  if (cache.size >= MAX_CACHE) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(normalizedName, result);
  return result;
}

/** Registry records belong to the ICANN registrable domain, even on hosted sites. */
export function registrationDomain(name: string): string {
  const ascii = toAsciiDomain(name);
  return parse(ascii).domain ?? ascii;
}

export function getRootDomain(name: string): string {
  return parseDomain(name).rootDomain;
}

export function isValidDomain(name: string): boolean {
  return parseDomain(name).isValid;
}

/**
 * Convert a possibly-Unicode (IDN) domain to its ASCII/punycode form.
 * DoH endpoints, RDAP, and crt.sh all reject raw Unicode query names,
 * `münchen.de` must be sent as `xn--mnchen-3ya.de`. The URL parser applies
 * IDNA per the WHATWG spec (and handles `_dmarc.`-style underscore labels).
 * Returns the input unchanged if it can't be parsed as a hostname.
 */
export function toAsciiDomain(name: string): string {
  try {
    return new URL(`http://${name}`).hostname;
  } catch {
    return name;
  }
}

/**
 * Extract the hostname from user input that looks like a URL: handles full
 * URLs, scheme-less `host/path`, `host:port`, and `host?query` forms.
 */
export function extractDomainFromUrl(url: string): string {
  try {
    return new URL(url.includes('://') ? url : `http://${url}`).hostname;
  } catch {
    return '';
  }
}
