import { error } from '@sveltejs/kit';
import { createHandler } from '#lib/server/handler.ts';
import { lookupAsn } from '@ldns/core/asn-query';
import { isIPv4, isIPv6 } from '@ldns/core/ptr';

const handler = createHandler({
  endpoint: 'asn',
  cacheParams: ['ip'],
  browserMaxAge: 3600,
  async run({ url, request }) {
    const ip = url.searchParams.get('ip');
    if (!ip) throw error(400, 'Missing ip parameter');
    if (!isIPv4(ip) && !isIPv6(ip)) throw error(400, 'Invalid IP address');

    const info = await lookupAsn(ip, request.signal);
    return { ok: true as const, ...info };
  },
  cacheIf: (result) => result.asn !== null
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
