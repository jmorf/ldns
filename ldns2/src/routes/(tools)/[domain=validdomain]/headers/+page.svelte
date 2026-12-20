<script lang="ts">
  import { getDomain } from '#lib/state.svelte.ts';
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { proxy, type HeadersResponse } from '#lib/proxy-client.ts';
  import SEOToolPage from '#lib/components/SEOToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import SkeletonRows from '#lib/components/SkeletonRows.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import { HEADERS_PAGE } from '#lib/utils/seoContent.ts';

  const domain = getDomain();

  let result = $state<HeadersResponse | null>(null);
  let loading = $state(false);
  let error = $state('');
  let filter = $state('');

  async function load(force = false) {
    loading = true;
    error = '';
    try {
      result = await proxy.headers(domain.name, { signal: domain.signal, force });
    } catch (e) {
      error = e instanceof Error ? e.message : 'Headers lookup failed';
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    if (!result) load();
  });

  const filtered = $derived.by(() => {
    if (!result) return [] as Array<[string, string]>;
    const entries = Object.entries(result.headers).sort((a, b) => a[0].localeCompare(b[0]));
    if (!filter) return entries;
    const f = filter.toLowerCase();
    return entries.filter(([k, v]) => k.toLowerCase().includes(f) || String(v).toLowerCase().includes(f));
  });
</script>

<SEO title="{page.params.domain} HTTP Response Headers" description="Inspect public HTTP response headers returned by {page.params.domain}." />

<SEOToolPage
  config={HEADERS_PAGE}
  domainName={domain.name}
  isLoading={loading}
  error={error}
>
  {#snippet actions()}
    <ShareButton />
    <RefreshButton onClick={() => load(true)} loading={loading} variant="secondary" />
  {/snippet}

  {#if loading && !result}
    <SkeletonRows rows={6} />
  {:else if result}
    <div class="space-y-3">
      <p class="text-xs text-fg-muted break-all">
        HTTP {result.status} · {result.url} · Cookies omitted {#if result.observedAt}· Checked {new Date(result.observedAt).toLocaleString()}{/if}
      </p>
      <input
        bind:value={filter}
        placeholder="Filter headers…"
        class="w-full px-3 py-2 bg-surface border border-line rounded-lg text-sm text-fg placeholder-fg-subtle focus:outline-none focus:border-primary-500"
      />
      <div class="bg-surface border border-line rounded-xl divide-y divide-line">
        {#each filtered as [k, v]}
          <div class="flex items-start justify-between gap-3 p-3 group">
            <div class="flex-1 min-w-0">
              <p class="font-mono text-[11px] text-primary-400">{k}</p>
              <p class="font-mono text-xs text-fg break-all mt-1">{v}</p>
            </div>
            <CopyButton text={v} />
          </div>
        {/each}
      </div>
    </div>
  {/if}
</SEOToolPage>
