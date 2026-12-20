<script lang="ts">
  import { getDomain } from '#lib/state.svelte.ts';
  import { useToolPage } from '#lib/utils/useToolPage.svelte.ts';
  import { lookupCaaPolicy, type CaaPolicy } from '@ldns/core/caa-check';
  import SEOToolPage from '#lib/components/SEOToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import CaaIssuerCheck from '#lib/components/CaaIssuerCheck.svelte';
  import { CAA_PAGE } from '#lib/utils/seoContent.ts';

  const domain = getDomain();
  let policy = $state<CaaPolicy | null>(null);
  let error = $state('');
  let loading = $state(true);
  const records = $derived(domain.toolState.dns.data?.CAA ?? []);

  const { handleRefresh } = useToolPage(async force => {
    loading = true;
    policy = null;
    error = '';
    try {
      const data = await domain.lookupDnsRecordsWithToolState('CAA');
      if (data) {
        policy = await lookupCaaPolicy(data.CAA[0]?.owner || domain.name, data.CAA.map(r => r.data),
          domain.queryConfig.endpoint, domain.signal, force);
      }
    } catch {
      error = 'Could not determine the inherited CAA policy. Try refreshing.';
    } finally {
      loading = false;
    }
  }, 'dns');
</script>

<SEO title={CAA_PAGE.title(domain.name)} description={CAA_PAGE.description(domain.name)} />

<SEOToolPage config={CAA_PAGE} domainName={domain.name} isLoading={loading} error={error || domain.toolState.dns.error}>
  {#snippet actions()}
    <ShareButton />
    <RefreshButton onClick={handleRefresh} {loading} variant="secondary" />
  {/snippet}
  {#if policy}
    <CaaIssuerCheck {policy} />
    {#if policy.owner && !records.length}
      <p class="text-xs text-fg-muted my-3">No CAA at {domain.name}. This policy is inherited.</p>
    {/if}
    {#each policy.records as value, i}
      <div class="flex justify-between gap-3 p-4 border-b border-line">
        <div class="min-w-0">
          <p class="font-mono text-sm text-fg break-all">{value}</p>
          {#if records[i]}<p class="text-[11px] text-fg-muted mt-1">TTL {records[i].ttl}s</p>{/if}
        </div>
        <CopyButton text={value} size="sm" variant="compact" />
      </div>
    {/each}
  {/if}
</SEOToolPage>
