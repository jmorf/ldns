import { error } from '@sveltejs/kit';
import { createHandler } from '#lib/server/handler.ts';
import { isPlausibleDomain } from '#lib/server/ssrf.ts';
import { classifyUpstreamError } from '#lib/server/upstream-errors.ts';
import { fetchTlsCertificate } from '@ldns/core/tls-query';

const handler = createHandler({
  endpoint: 'tls',
  browserMaxAge: 3600,
  async run({ url, request }) {
    const domain = url.searchParams.get('domain');
    if (!domain) throw error(400, 'Missing domain parameter');
    // Only crt.sh receives a request. A logged name need not currently resolve.
    if (!isPlausibleDomain(domain)) throw error(400, 'Invalid domain format');

    try {
      const cert = await fetchTlsCertificate(domain, request.signal);
      if (!cert) {
        return {
          ok: false as const,
          domain,
          reason: 'no-results' as const,
          error: 'crt.sh did not return a matching non-expired certificate. This does not establish which certificate the server uses.'
        };
      }
      return { ok: true as const, domain, certificate: cert };
    } catch (err) {
      const failure = classifyUpstreamError(err, { service: 'crt.sh', notFoundIsEmpty: true });
      return {
        ok: false as const,
        domain,
        reason: failure.reason,
        error: failure.message
      };
    }
  }
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
