// Single implementation lives in @ldns/core. The extension popup is a
// privileged context (host permissions + storage), so every remote-derived
// href must go through safeHttpUrl.
export { safeHttpUrl } from '@ldns/core/url';

export function webTabDomain(url?: string): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return hostname.includes('.') ? hostname : null;
  } catch {
    return null;
  }
}
