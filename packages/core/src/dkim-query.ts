import type { DkimResult, DkimSelector, DnsEndpoint } from './types';
import { queryDns } from './dns-query';

/** Common selectors used by major email providers and ESPs. */
const COMMON_SELECTORS = [
  'default',
  'google',
  'selector1',
  'selector2',
  's1',
  's2',
  'k1',
  'k2',
  'mail',
  'dkim',
  'mte1',
  'pm',
  'mxvault',
  'protonmail',
  'protonmail2',
  'protonmail3',
  'sm',
  'smtp',
  'cm',
  'smtpapi',
  'm1',
  'mandrill'
];

// queryDns already joins character strings within a single TXT record.
// Separate records can contain different keys and must stay separate.
function parseSelector(selector: string, raw: string): DkimSelector | null {
  const parts = raw.split(';').map(part => part.trim()).filter(Boolean);
  if (!parts.some(part => /^v\s*=\s*DKIM1$/i.test(part) || /^p\s*=/.test(part))) return null;
  const tags: Record<string, string> = Object.create(null);
  let invalid = false;
  for (const [i, part] of parts.entries()) {
    const eq = part.indexOf('=');
    const name = part.slice(0, eq).trim();
    if (eq < 1 || name in tags || (name === 'v' && i !== 0)) invalid = true;
    tags[name] = part.slice(eq + 1).trim();
  }
  const algorithm = tags.k ?? 'rsa';
  const key = tags.p?.replace(/\s/g, '');
  if (tags.v !== undefined && tags.v !== 'DKIM1') invalid = true;
  if (!['rsa', 'ed25519'].includes(algorithm) || key === undefined) invalid = true;
  // Only validate the DNS presentation. A published key does not prove signing.
  if (key) {
    try {
      const bytes = atob(key);
      // Both raw RSA and SubjectPublicKeyInfo encodings start with a DER sequence.
      if (algorithm === 'rsa' && bytes.charCodeAt(0) !== 0x30) invalid = true;
      if (algorithm === 'ed25519' && bytes.length !== 32) invalid = true;
    } catch {
      invalid = true;
    }
  }
  const status = invalid ? 'invalid' : key ? 'published' : 'revoked';
  return { selector, raw, algorithm, status, policy: tags.t ?? '' };
}

export async function queryDkim(
  domain: string,
  endpoint: DnsEndpoint = 'cloudflare',
  signal?: AbortSignal
): Promise<DkimResult> {
  let failed = 0;
  const results = await Promise.all(
    COMMON_SELECTORS.map(async (selector) => {
      try {
        const dns = await queryDns(domain, ['TXT'], `${selector}._domainkey`, endpoint, signal);
        return dns.TXT.map(r => parseSelector(selector, r.data))
          .filter((key): key is DkimSelector => !!key);
      } catch {
        failed++;
        return [];
      }
    })
  );

  signal?.throwIfAborted();
  const probed = COMMON_SELECTORS.length - failed;
  if (!probed) throw new Error('DKIM lookup failed. No selectors could be checked.');
  const found = results.filter(keys => keys.some(key => key.status === 'published')).length;
  return { selectors: results.flat(), found, probed, failed };
}
