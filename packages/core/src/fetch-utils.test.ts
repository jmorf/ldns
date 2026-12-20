import { afterEach, expect, it, vi } from 'vitest';
import { fetchJson } from './fetch-utils';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('counts actual bytes across chunks and cancels an oversized stream', async () => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('"ab'));
      controller.enqueue(new TextEncoder().encode('cd"'));
    },
    cancel
  });
  vi.stubGlobal('fetch', async () => new Response(body));
  await expect(fetchJson('https://example.com', {}, 5000, 5)).rejects.toThrow(/too large/);
  expect(cancel).toHaveBeenCalledOnce();
});

it('keeps a deadline active after headers have arrived', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', async (_url: string, { signal }: { signal: AbortSignal }) =>
    new Response(new ReadableStream({
      start(controller) {
        signal.addEventListener('abort', () => controller.error(signal.reason));
      }
    }))
  );
  const result = expect(fetchJson('https://example.com', {}, 20)).rejects.toMatchObject({ name: 'TimeoutError' });
  await vi.advanceTimersByTimeAsync(20);
  await result;
});

it('does not start I/O for an already cancelled lookup', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(fetchJson('https://example.com', { signal: AbortSignal.abort() }))
    .rejects.toMatchObject({ name: 'AbortError' });
  expect(fetch).not.toHaveBeenCalled();
});
