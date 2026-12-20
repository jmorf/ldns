import { error } from '@sveltejs/kit';
import { createHandler } from '#lib/server/handler.ts';
import { isPlausibleDomain } from '#lib/server/ssrf.ts';
import { checkHstsPreload } from '@ldns/core/security-checks';

const handler = createHandler({
  endpoint: 'hsts-preload',
  browserMaxAge: 3600,
  async run({ url, request }) {
    const domain = url.searchParams.get('domain');
    if (!domain) throw error(400, 'Missing domain parameter');
    if (!isPlausibleDomain(domain)) throw error(400, 'Invalid domain format');

    const status = await checkHstsPreload(domain, request.signal);
    return { ok: true as const, domain, status };
  },
  cacheIf: (result) => result.status !== null
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
