<script lang="ts">
  import DnsAnswers from '#lib/components/DnsAnswers.svelte';
  import { getDomain } from '#lib/state.svelte.ts';
  import { page } from '$app/state';
  import SEOToolPage from '#lib/components/SEOToolPage.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import CopyButton from '#lib/components/CopyButton.svelte';
  import AsnInline from '#lib/components/AsnInline.svelte';
  import { specialIpLabel } from '@ldns/core/ip';
  import { lookupPtrBatch } from '@ldns/core/ptr';
  import { proxy, lookupByIp, type AsnResponse } from '#lib/proxy-client.ts';
  import { REVERSE_DNS_PAGE } from '#lib/utils/seoContent.ts';
  import { useToolPage } from '#lib/utils/useToolPage.svelte.ts';

  const domain = getDomain();

  let ptrResults = $state<Record<string, string | null>>({});
  let asnByIp = $state<Record<string, AsnResponse>>({});
  let loading = $state(false);

  async function doLookup() {
    if (!domain.name || !domain.isValid) return;

    loading = true;
    ptrResults = {};
    asnByIp = {};

    try {
      const ips = (await domain.lookupAddresses()).filter(ip => !specialIpLabel(ip));
      await Promise.all([
        lookupPtrBatch(ips, domain.signal, domain.queryConfig.endpoint).then(data => { ptrResults = data; }),
        lookupByIp(ips, proxy.asn, domain.signal).then(data => { asnByIp = data; })
      ]);
    } catch (error) {
      if (!domain.signal.aborted) throw error;
    } finally {
      loading = false;
    }
  }

  const { handleRefresh } = useToolPage(doLookup, 'dns');

  const aRecords = $derived(domain.toolState.dns.data?.A ?? []);
  const aaaaRecords = $derived(domain.toolState.dns.data?.AAAA ?? []);
  const allRecords = $derived([...aRecords, ...aaaaRecords]);
</script>

<SEO title={REVERSE_DNS_PAGE.title(page.params.domain ?? '')} description={REVERSE_DNS_PAGE.description(page.params.domain ?? '')} />

<SEOToolPage
  config={REVERSE_DNS_PAGE}
  domainName={domain.name}
  isLoading={domain.toolState.dns.loading}
  error={domain.toolState.dns.error}
>
  {#snippet actions()}
    <ShareButton />
    <RefreshButton onClick={handleRefresh} loading={loading || domain.toolState.dns.loading} variant="secondary" />
  {/snippet}

  <DnsAnswers addressOnly>
    {#if allRecords.length > 0}
      <div class="bg-surface-2 border border-line rounded-xl divide-y divide-line">
        {#each allRecords as record}
          {const special = $derived(specialIpLabel(record.data))}
          {const isV6 = $derived(String(record.data).includes(':'))}
          <div class="p-4 flex items-start gap-4 group">
            <div class="flex-shrink-0">
              <span class="font-mono text-[10px] uppercase tracking-wider text-fg-subtle">{isV6 ? 'IPv6' : 'IPv4'}</span>
            </div>
            <div class="flex-1 min-w-0 space-y-1.5">
              <p class="font-mono text-sm text-fg break-all">{record.data}</p>
              <p class="text-[11px] font-mono">
                <span class="text-fg-subtle">PTR </span>
                {#if special}
                  <span class="text-fg-muted">{special} · skipped</span>
                {:else if ptrResults[record.data] === null}
                  <span class="text-warn-400">Unavailable</span>
                {:else if ptrResults[record.data] === undefined && loading}
                  <span class="text-fg-subtle italic">resolving…</span>
                {:else if ptrResults[record.data]}
                  <span class="text-ok-400 break-all">{ptrResults[record.data]}</span>
                {:else}
                  <span class="text-fg-subtle">no PTR record</span>
                {/if}
              </p>
              {#if asnByIp[record.data]}
                <AsnInline info={asnByIp[record.data]} />
              {/if}
            </div>
            <CopyButton text={record.data} size="sm" variant="compact" />
          </div>
        {/each}
      </div>
    {:else if domain.toolState.dns.hasData}
      <div class="bg-surface-2 border border-line rounded-xl p-6 text-center">
        <p class="text-fg-muted text-sm">No A or AAAA records found for {domain.name}. Reverse DNS needs an IP first.</p>
      </div>
    {/if}
  </DnsAnswers>
</SEOToolPage>
