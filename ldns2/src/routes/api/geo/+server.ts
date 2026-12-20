import { UpstreamError } from '@ldns/core/upstream-errors';
import { error } from '@sveltejs/kit';
import { createHandler } from '#lib/server/handler.ts';
import { isIPv4, isIPv6 } from '@ldns/core/ptr';
import { lookupGeo } from '@ldns/core/geo-query';

const handler = createHandler({
  endpoint: 'geo',
  cacheParams: ['ip'],
  browserMaxAge: 3600,
  async run({ url, request }) {
    const ip = url.searchParams.get('ip');
    if (!ip) throw error(400, 'Missing ip parameter');
    if (!isIPv4(ip) && !isIPv6(ip)) throw error(400, 'Invalid IP address');

    try {
      return { ok: true as const, ...await lookupGeo(ip, request.signal) };
    } catch (err) {
      return {
        ok: false as const,
        ip,
        reason: err instanceof UpstreamError && err.status === 429 ? 'rate-limited' : undefined,
        error: err instanceof Error ? err.message : 'IP location lookup failed'
      };
    }
  }
});

export const GET = handler.GET;
export const OPTIONS = handler.OPTIONS;
