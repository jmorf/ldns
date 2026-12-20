import type { ServerInfo, RedirectHop, RedirectTrace, ServerAnalysis } from './types';
import { withTimeout } from './fetch-utils';

export type UrlGuard = (url: string) => void | Promise<void>;

export interface AnalyzeOptions {
  useHttp?: boolean;
  /**
   * Optional SSRF guard applied to every fetched URL, including each redirect
   * hop. Server callers pass one; the extension omits it (the user is fetching
   * on their own behalf from their own browser/network).
   */
  guard?: UrlGuard;
  /** Optional AbortSignal so callers can cancel the whole analysis. */
  signal?: AbortSignal;
}

const MAX_REDIRECTS = 20;

/** Preserve full URLs for the requests, omit query strings and fragments in public results. */
function displayUrl(url: string, guard?: UrlGuard): string {
  return guard ? url.split(/[?#]/, 1)[0] : url;
}

function serverInfo(response: Response, url: string, responseTime: number, guard?: UrlGuard): ServerInfo {
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    if (guard && (key === 'set-cookie' || key === 'set-cookie2' || key === 'location')) return;
    headers[key] = value;
  });
  return {
    url: displayUrl(response.url || url, guard),
    observedAt: new Date().toISOString(),
    status: response.status,
    statusText: response.statusText,
    responseTime,
    headers,
    server: headers['server'] || null,
    poweredBy: headers['x-powered-by'] || null,
    contentType: headers['content-type'] || null,
    contentLength: headers['content-length'] ? parseInt(headers['content-length']) : null,
    lastModified: headers['last-modified'] || null,
    cacheControl: headers['cache-control'] || null,
    age: headers['age'] ? parseInt(headers['age']) : null,
    etag: headers['etag'] || null,
    via: headers['via'] || null,
    xCache: headers['x-cache'] || null
  };
}

async function requestHeaders(url: string, signal: AbortSignal, redirect: RequestRedirect) {
  const options = { signal, redirect, cache: 'no-store', credentials: 'omit' } as const;
  try {
    const head = await fetch(url, { ...options, method: 'HEAD' });
    if (head.status !== 405 && head.status !== 501) return head;
  } catch (err) {
    if (signal.aborted) throw err;
  }
  // Some origins do not implement HEAD. Discard the body immediately.
  const response = await fetch(url, { ...options, method: 'GET' });
  await response.body?.cancel().catch(() => {});
  return response;
}

/** One walk produces both the trace and the final headers. */
async function inspect(
  input: string, { useHttp, guard }: AnalyzeOptions, signal: AbortSignal
): Promise<{ info: ServerInfo; trace: RedirectTrace }> {
  const originalUrl = /^https?:\/\//i.test(input) ? input : `${useHttp ? 'http' : 'https'}://${input}`;
  let url = originalUrl;
  const hops: RedirectHop[] = [];
  const visited = new Set<string>();
  const started = performance.now();

  for (;;) {
    signal.throwIfAborted();
    const target = new URL(url);
    target.hash = '';
    if (visited.has(target.href)) throw new Error('Redirect loop');
    visited.add(target.href);
    await guard?.(url);
    const start = performance.now();
    let response = await requestHeaders(url, signal, 'manual');
    let responseTime = Math.round(performance.now() - start);
    if (response.type === 'opaqueredirect') {
      // Browsers hide intermediate hops. Only an unguarded browser can follow.
      if (guard) throw new Error('Cannot verify redirect');
      const followStart = performance.now();
      response = await requestHeaders(url, signal, 'follow');
      if (response.url && response.url !== url) {
        hops.push({ url, location: response.url, status: 0, statusText: 'Redirect status hidden by browser', responseTime, server: null });
        url = response.url;
      }
      responseTime = Math.round(performance.now() - followStart);
    }

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      if (hops.length >= MAX_REDIRECTS) throw new Error('Too many redirects');
      let next: string;
      try {
        next = new URL(location, url).href;
      } catch {
        throw new Error('Invalid redirect location');
      }
      hops.push({
        url: displayUrl(url, guard),
        location: displayUrl(next, guard),
        status: response.status,
        statusText: response.statusText,
        responseTime,
        server: response.headers.get('server')
      });
      url = next;
      continue;
    }

    return {
      info: serverInfo(response, url, responseTime, guard),
      trace: {
        originalUrl: displayUrl(originalUrl, guard),
        finalUrl: displayUrl(url, guard),
        hops,
        totalTime: Math.round(performance.now() - started),
        redirectCount: hops.length,
        finalStatus: response.status,
        finalStatusText: response.statusText
      }
    };
  }
}

function inspectServer(url: string, options: AnalyzeOptions) {
  return withTimeout(options.signal, 30_000, signal => inspect(url, options, signal));
}

export async function fetchServerInfo(
  url: string, useHttp = false, guard?: UrlGuard, signal?: AbortSignal
): Promise<ServerInfo> {
  return (await inspectServer(url, { useHttp, guard, signal })).info;
}

export async function traceRedirects(
  url: string, useHttp = false, guard?: UrlGuard, signal?: AbortSignal
): Promise<RedirectTrace> {
  return (await inspectServer(url, { useHttp, guard, signal })).trace;
}

export async function analyzeServer(url: string, options: AnalyzeOptions = {}): Promise<ServerAnalysis> {
  const { info, trace } = await inspectServer(url, options);
  return { info, redirects: trace.hops.length ? trace : null, error: null };
}

/**
 * Get response time color based on speed
 */
export function getResponseTimeColor(ms: number): 'green' | 'yellow' | 'red' {
  if (ms < 200) return 'green';
  if (ms < 500) return 'yellow';
  return 'red';
}

/**
 * Get HTTP status color
 */
export function getStatusColor(status: number): 'green' | 'yellow' | 'red' | 'gray' {
  if (status >= 200 && status < 300) return 'green';
  if (status >= 300 && status < 400) return 'yellow';
  if (status >= 400) return 'red';
  return 'gray';
}

/**
 * Format response time for display
 */
export function formatResponseTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}
