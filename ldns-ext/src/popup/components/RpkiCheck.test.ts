// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import RpkiCheck from './RpkiCheck.svelte';

it('only checks the selected public route after an explicit click', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ data: { status: 'valid' } }));
  vi.stubGlobal('fetch', fetch);
  const target = document.createElement('div');
  const component = mount(RpkiCheck, { target, props: { asn: 13335, prefix: '1.1.1.0/24' } });
  try {
    flushSync();
    expect(fetch).not.toHaveBeenCalled();
    const button = target.querySelector('button')!;
    expect(button.textContent).toContain('RIPEstat');
    button.click();
    await vi.waitFor(() => expect(target.textContent).toContain('Valid.'));
    expect(fetch).toHaveBeenCalledOnce();
  } finally {
    await unmount(component);
    vi.unstubAllGlobals();
  }
});
