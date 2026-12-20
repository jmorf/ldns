import { error } from '@sveltejs/kit';
import { createHandler } from '#lib/server/handler.ts';
import { isPlausibleDomain } from '#lib/server/ssrf.ts';
import { queryDkim } from '@ldns/core/dkim-query';

const handler = createHandler({
  endpoint: 'dkim',
  async run({ url, request }) {
    const domain = url.searchParams.get('domain');
    if (!domain) throw error(400, 'Missing domain parameter');
    if (!isPlausibleDomain(domain)) throw error(400, 'Invalid domain format');

    try {
      const data = await queryDkim(domain, 'cloudflare', request.signal);
      return { ok: true as const, domain, ...data };
    } catch {
      throw error(502, 'DKIM lookup failed. No selectors could be checked.');
    }
  },
  cacheIf: result => !result.failed
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
