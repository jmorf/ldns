import { createHandler } from '#lib/server/handler.ts';
import { publicTarget } from '#lib/server/ssrf.ts';
import { analyzeServer } from '@ldns/core/server-info';
import { detectTechnologies } from '@ldns/core/tech-detect';
import { auditSecurityHeaders, detectAltSvc } from '@ldns/core/security-checks';

const handler = createHandler({
  endpoint: 'server',
  cacheParams: ['domain', 'http'],
  async run({ url, request }) {
    const { domain, guard, signal } = await publicTarget(url, request.signal);

    const useHttp = url.searchParams.get('http') === '1';
    let analysis;
    try {
      analysis = await analyzeServer(domain, { useHttp, guard, signal });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Failed to fetch';
      // Return a structured error, not a 5xx, clients expect JSON.
      return {
        ok: false as const,
        error: message,
        domain
      };
    }

    const headers = analysis.info?.headers ?? {};
    return {
      ok: true as const,
      domain,
      info: analysis.info,
      redirects: analysis.redirects,
      tech: detectTechnologies(headers),
      altSvc: detectAltSvc(headers),
      securityHeaders: auditSecurityHeaders(headers)
    };
  },
  cacheIf: result => !!result.info && result.info.status !== 429 && result.info.status < 500
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
