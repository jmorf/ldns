import { error } from '@sveltejs/kit';
import { createPublicUrlGuard, ensurePublicHost } from '@ldns/core/ssrf';

export {
  isPlausibleDomain,
  isPrivateIPv4,
  isPrivateIPv6,
  ensurePublicHost,
  assertRedirectTarget
} from '@ldns/core/ssrf';

/** Validate the initial host and keep redirect validation local to this lookup. */
export async function publicTarget(url: URL, client: AbortSignal, timeoutMs = 30_000) {
  const domain = url.searchParams.get('domain');
  if (!domain) throw error(400, 'Missing domain parameter');
  const signal = AbortSignal.any([client, AbortSignal.timeout(timeoutMs)]);
  const check = await ensurePublicHost(domain, signal);
  if (!check.ok) throw error(400, check.reason);
  return { domain, signal, guard: createPublicUrlGuard(domain, signal) };
}
