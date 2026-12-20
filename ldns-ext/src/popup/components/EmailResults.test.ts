// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { extensionState as state } from '$lib/state/extension-state.svelte';
import EmailResults from './EmailResults.svelte';

it('shows partial mail results and inherited testing policy without repeating the SPF query', async () => {
  const records: Record<string, string> = {
    'mail.example.com': 'v=spf1 -all include:skip.example.com',
    '_dmarc.example.com': 'v=DMARC1; p=reject; t=y; psd=n; pct=10',
    '_smtp._tls.mail.example.com': 'v=TLSRPTv1; rua=mailto:tls@example.com',
    'default._domainkey.mail.example.com': 'v=DKIM1; p='
  };
  const queries: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    const params = new URL(url).searchParams;
    const name = params.get('name')!;
    if (params.get('type') === 'MX') return Response.json({ Status: 0, Answer: [{ type: 15, TTL: 60, data: '0 .' }] });
    queries.push(name);
    const data = records[name];
    return Response.json({ Status: name.startsWith('_mta-sts') ? 2 : 0, Answer: data ? [{ type: 16, TTL: 60, data }] : [] });
  });
  state.domain = 'mail.example.com';
  const target = document.createElement('div');
  const component = mount(EmailResults, { target });
  try {
    await state.loadTab('email', true);
    flushSync();
    expect(queries.filter(name => name === state.domain)).toHaveLength(1);
    expect(queries).not.toContain('skip.example.com');
    for (const text of ['Declines mail', 'Could not check MTA-STS', 'inherited', 'Testing (t=y)', 'quarantine', 'Legacy pct=10', 'revoked', 'tls@example.com']) {
      expect(target.textContent).toContain(text);
    }
  } finally {
    await unmount(component);
    state.reset();
    vi.unstubAllGlobals();
  }
});
