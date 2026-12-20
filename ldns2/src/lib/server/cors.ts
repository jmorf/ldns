/**
 * Origin allow-list and CORS header helpers shared by every /api/* endpoint.
 */

const ALLOWED_ORIGINS = new Set([
  'https://ldns.com',
  'https://www.ldns.com',
  'chrome-extension://ehgkpjkmaichihneengcigkaoejmcofn'
]);

if (import.meta.env.DEV) {
  ALLOWED_ORIGINS.add('http://localhost:5173');
  ALLOWED_ORIGINS.add('http://localhost:4173');
  ALLOWED_ORIGINS.add('chrome-extension://caoebmdbbigeealihbnpofijebnoajpm');
}

// Firefox generates a different UUID per installation. This validates the
// origin format only. Any Firefox add-on may request this rate-limited public data.
const FIREFOX_ORIGIN = /^moz-extension:\/\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

export function isAllowedOrigin(origin: string | null): boolean {
  // Same-origin GETs and non-browser clients can omit Origin.
  return !origin || ALLOWED_ORIGINS.has(origin) || FIREFOX_ORIGIN.test(origin);
}

export function corsHeaders(origin: string | null): Record<string, string> {
  // For same-origin requests Origin is null/empty, echo back ldns.com so we
  // never emit `Access-Control-Allow-Origin: null`.
  const allowed = origin && isAllowedOrigin(origin) ? origin : 'https://ldns.com';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin'
  };
}
