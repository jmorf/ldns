import { createHandler } from '#lib/server/handler.ts';
import { publicTarget } from '#lib/server/ssrf.ts';

interface Probe {
  name: string;
  path: string;
  description: string;
}

const PROBES: Probe[] = [
  { name: 'security.txt', path: '/.well-known/security.txt', description: 'Vulnerability disclosure contact (RFC 9116)' },
  { name: 'robots.txt', path: '/robots.txt', description: 'Crawler directives' },
  { name: 'ads.txt', path: '/ads.txt', description: 'Authorized Digital Sellers' },
  { name: 'humans.txt', path: '/humans.txt', description: 'Team / credits' },
  { name: 'sitemap.xml', path: '/sitemap.xml', description: 'XML sitemap' }
];

interface ProbeResult extends Probe {
  found: boolean;
  status: number | null;
  url: string;
  size: number | null;
}

async function probe(origin: string, p: Probe, signal: AbortSignal): Promise<ProbeResult> {
  const url = `${origin}${p.path}`;
  try {
    // Show the status without following redirects or inferring file contents.
    const res = await fetch(url, { method: 'HEAD', redirect: 'manual', signal });
    const len = res.headers.get('content-length');
    return {
      ...p,
      found: res.ok,
      status: res.type === 'opaqueredirect' ? null : res.status,
      url,
      size: len ? Number(len) : null
    };
  } catch {
    return { ...p, found: false, status: null, url, size: null };
  }
}

const handler = createHandler({
  endpoint: 'security-probes',
  async run({ url, request }) {
    const { domain, signal } = await publicTarget(url, request.signal, 10_000);

    const origin = `https://${domain}`;
    const results = await Promise.all(PROBES.map((p) => probe(origin, p, signal)));
    return { ok: true as const, domain, origin, probes: results };
  },
  cacheIf: (result) => result.probes.every((p) => p.status !== null && p.status !== 429 && p.status < 500)
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
