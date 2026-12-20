// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { extensionState as state } from '$lib/state/extension-state.svelte';
import SubdomainResults from './SubdomainResults.svelte';

it('loads rows on scroll and searches the entire set, including unrendered names', async () => {
  const subdomains = Array.from({ length: 2000 }, (_, i) => `host${i}.example.com`);
  state.subdomainState = {
    loading: false, error: '', hasData: true,
    data: { subdomains, total: subdomains.length, certificates: [], wildcards: [], source: 'crt.sh' }
  };
  const target = document.createElement('div');
  const component = mount(SubdomainResults, { target });
  try {
    flushSync();
    const rows = () => target.querySelectorAll('[aria-label="Copy subdomain"]');
    expect(rows()).toHaveLength(100);
    const list = rows()[0].parentElement!;
    vi.spyOn(list, 'scrollHeight', 'get').mockReturnValue(2800);
    list.scrollTop = 2700;
    list.dispatchEvent(new Event('scroll'));
    flushSync();
    expect(rows()).toHaveLength(200);
    const input = target.querySelector('input')!;
    input.value = 'HOST1999.';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('host1999.example.com');
  } finally {
    await unmount(component);
    state.reset();
  }
});
