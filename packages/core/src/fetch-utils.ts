export const DEFAULT_TIMEOUT_MS = 15_000;
export const CT_MAX_BYTES = 8 * 1024 * 1024;

/** Keep the deadline and caller cancellation active until the work finishes. */
export async function withTimeout<T>(
  outer: AbortSignal | null | undefined,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  outer?.throwIfAborted();
  const controller = new AbortController();
  const onAbort = () => controller.abort(outer?.reason);
  outer?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(
    () => controller.abort(new DOMException('Request timed out', 'TimeoutError')),
    timeoutMs
  );
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', onAbort);
  }
}

/** Header-only requests. Use fetchJson for callers that also consume a body. */
export function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<Response> {
  return withTimeout(init.signal, timeoutMs, signal => fetch(url, { ...init, signal }));
}

/** Count actual decoded bytes, including chunked and compressed responses. */
export function fetchJson<T = unknown>(
  url: string,
  init: RequestInit = {},
  timeoutMs = DEFAULT_TIMEOUT_MS,
  maxBytes = 1024 * 1024
) {
  return withTimeout(init.signal, timeoutMs, async signal => {
    const response = await fetch(url, { ...init, signal });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return { response, data: undefined };
    }
    if (!response.body) return { response, data: await response.json() as T };

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new RangeError('Lookup response too large');
      }
      text += decoder.decode(value, { stream: true });
    }
    return { response, data: JSON.parse(text + decoder.decode()) as T };
  });
}

/** True if the error is an abort or timeout from fetchWithTimeout. */
export function isAbortOrTimeout(err: unknown): boolean {
  if (err instanceof DOMException) {
    return err.name === 'TimeoutError' || err.name === 'AbortError';
  }
  return err instanceof Error && (err.message.includes('aborted') || err.message.includes('timed out'));
}
