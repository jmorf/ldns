import type { Handle } from '@sveltejs/kit/hooks';

/**
 * Security response headers for ldns.com.
 *
 * ldns.com audits other sites' security headers, so it should set a strong set
 * itself. These are applied in the SvelteKit worker, so they cover every SSR'd
 * HTML document and every /api/* response. (Immutable static assets are served
 * directly by Cloudflare's asset layer and don't need them.)
 */

const SECURITY_HEADERS: Record<string, string> = {
  // Don't let browsers MIME-sniff responses into a different content type.
  'X-Content-Type-Options': 'nosniff',
  // Anti-clickjacking for legacy UAs; CSP frame-ancestors covers modern ones.
  'X-Frame-Options': 'SAMEORIGIN',
  // Don't leak the full looked-up URL (which contains the domain) to upstreams.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'X-DNS-Prefetch-Control': 'off',
  // Disable powerful features the app never uses (and opt out of FLoC/Topics).
  'Permissions-Policy':
    'accelerometer=(), autoplay=(), camera=(), display-capture=(), encrypted-media=(), fullscreen=(self), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), usb=(), interest-cohort=(), browsing-topics=()',
  // 2 years, includeSubDomains, preload-eligible, the gold standard the
  // site's own HSTS audit recommends.
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload'
};

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);

  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(key)) response.headers.set(key, value);
  }

  return response;
};
