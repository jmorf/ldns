<script lang="ts">
  import { getDomain } from '#lib/state.svelte.ts';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { proxy, type DkimResponse } from '#lib/proxy-client.ts';
  import SEOToolPage from '#lib/components/SEOToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import SkeletonRows from '#lib/components/SkeletonRows.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import { DKIM_PAGE } from '#lib/utils/seoContent.ts';

  const domain = getDomain();

  let result = $state<DkimResponse | null>(null);
  let loading = $state(false);
  let error = $state('');

  async function load(force = false) {
    loading = true; error = ''; result = null;
    try { result = await proxy.dkim(domain.name, { signal: domain.signal, force }); }
    catch (e) { error = e instanceof Error ? e.message : 'DKIM probe failed'; }
    finally { loading = false; }
  }
  onMount(() => { if (!result) load(); });
</script>

<SEO title="{page.params.domain} DKIM Selectors" description="Published, revoked and malformed DKIM records for {page.params.domain}." />

<SEOToolPage
  config={DKIM_PAGE}
  domainName={domain.name}
  isLoading={loading}
  error={error}
>
  {#snippet actions()}
    <ShareButton />
    <RefreshButton onClick={() => load(true)} loading={loading} variant="secondary" />
  {/snippet}

  {#if loading && !result}
    <SkeletonRows rows={4} />
  {:else if result}
    {#if result.failed}
      <p class="text-sm text-warn-400 mb-2">Incomplete results. {result.failed} selector lookups failed.</p>
    {/if}
    {#if !result.selectors.length}
      <div class="bg-surface border border-line rounded-xl p-8 text-center">
        <p class="text-sm text-fg-muted">No DKIM records found at any of the {result.probed} probed selectors.</p>
        <p class="text-[11px] text-fg-subtle mt-2">DKIM keys live at <span class="font-mono">selector._domainkey.{domain.name}</span>. A non-standard selector may not be detected.</p>
      </div>
    {:else}
      <p class="text-sm text-fg-muted mb-3">Published keys at {result.found} of {result.probed} checked selectors. A DNS record alone cannot confirm that outgoing mail is signed.</p>
      <div class="bg-surface border border-line rounded-xl divide-y divide-line">
        {#each result.selectors as sel}
          <div class="p-4">
            <div class="flex items-center justify-between mb-2">
              <span class="font-mono text-xs text-primary-400">{sel.selector}._domainkey</span>
              <span class="flex items-center gap-2 text-[10px] text-fg-muted">
                {#if sel.algorithm}<span class="font-mono">{sel.algorithm}</span>{/if}
                <span class={sel.status === 'published' ? '' : 'text-warn-400'}>{sel.status}</span>
                {#if sel.policy.split(':').includes('y')}<span class="px-1 py-0.5 bg-warn-500/15 text-warn-400 border border-warn-500/30 rounded">testing</span>{/if}
              </span>
            </div>
            <p class="text-[11px] font-mono text-fg-muted break-all">{sel.raw}</p>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</SEOToolPage>
