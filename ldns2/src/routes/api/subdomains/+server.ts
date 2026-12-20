import { error } from '@sveltejs/kit';
import { createHandler } from '#lib/server/handler.ts';
import { isPlausibleDomain } from '#lib/server/ssrf.ts';
import { classifyUpstreamError } from '#lib/server/upstream-errors.ts';
import { discoverSubdomains } from '@ldns/core/subdomain-query';

const handler = createHandler({
  endpoint: 'subdomains',
  async run({ url, request }) {
    const domain = url.searchParams.get('domain');
    if (!domain) throw error(400, 'Missing domain parameter');
    if (!isPlausibleDomain(domain)) throw error(400, 'Invalid domain format');

    try {
      // Shared Worker egress IPs, so CertSpotter is a rescue only, used when
      // crt.sh has already failed, never as a first choice.
      const data = await discoverSubdomains(domain, { certSpotter: 'fallback', signal: request.signal });
      return { ok: true as const, domain, ...data };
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
