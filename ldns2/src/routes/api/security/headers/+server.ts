import { createHandler } from '#lib/server/handler.ts';
import { publicTarget } from '#lib/server/ssrf.ts';
import { fetchServerInfo } from '@ldns/core/server-info';
import { auditSecurityHeaders } from '@ldns/core/security-checks';

const handler = createHandler({
  endpoint: 'security-headers',
  async run({ url, request }) {
    const { domain, guard, signal } = await publicTarget(url, request.signal);

    const info = await fetchServerInfo(domain, false, guard, signal);
    return {
      ok: true as const,
      domain,
      url: info.url,
      status: info.status,
      headers: info.headers,
      audit: auditSecurityHeaders(info.headers)
    };
  },
  cacheIf: result => result.status !== 429 && result.status < 500
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
