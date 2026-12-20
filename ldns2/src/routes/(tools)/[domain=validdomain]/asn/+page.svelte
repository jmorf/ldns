<script lang="ts">
  import { specialIpLabel } from '@ldns/core/ip';
  import { getDomain } from '#lib/state.svelte.ts';
  import { useToolPage } from '#lib/utils/useToolPage.svelte.ts';
  import { page } from '$app/state';
  import { proxy, lookupByIp, type AsnResponse } from '#lib/proxy-client.ts';
  import SEOToolPage from '#lib/components/SEOToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import SkeletonRows from '#lib/components/SkeletonRows.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import RpkiCheck from '#lib/components/RpkiCheck.svelte';
  import { ASN_PAGE } from '#lib/utils/seoContent.ts';

  const domain = getDomain();

  let ips = $state<string[]>([]);
  let results = $state<Record<string, AsnResponse>>({});
  let loading = $state(false);
  let error = $state('');

  const { handleRefresh } = useToolPage(async (force) => {
    loading = true;
    error = '';
    results = {};
    ips = await domain.lookupAddresses();
    if (ips.length === 0) {
      error = domain.toolState.dns.error || `No A or AAAA records found for ${domain.name}`;
    } else {
      results = await lookupByIp(ips, proxy.asn, domain.signal, force);
    }
    loading = false;
  }, 'dns');
</script>

<SEO title="{page.params.domain} ASN / Origin AS" description="Origin AS number, AS name, country, and announced prefix for every IP returned by {page.params.domain}." />

<SEOToolPage
  config={ASN_PAGE}
  domainName={domain.name}
  isLoading={loading}
  error={error}
>
  {#snippet actions()}
    <ShareButton />
    <RefreshButton onClick={handleRefresh} loading={loading} variant="secondary" />
  {/snippet}

  {#if loading && Object.keys(results).length === 0}
    <SkeletonRows rows={3} />
  {:else if ips.length > 0}
    <div class="bg-surface border border-line rounded-xl divide-y divide-line">
      {#each ips as ip}
        {const info = $derived(results[ip])}
        <div class="p-4 grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <p class="text-[10px] uppercase tracking-wider text-fg-subtle">IP</p>
            <p class="font-mono text-sm text-fg truncate" title={ip}>{ip}</p>
          </div>
          {#if info?.asn}
            <div class="col-span-2 md:col-span-4 space-y-2">
              {#each info.origins ?? [info.asn] as asn}
                <div>
                  <p class="text-sm text-fg">
                    <span class="font-mono">AS{asn}</span>
                    {#if asn === info.asn && info.asName} · {info.asName}{/if}
                  </p>
                  {#if info.prefix}<RpkiCheck {asn} prefix={info.prefix} />{/if}
                </div>
              {/each}
              {#if info.country}<p class="text-xs text-fg-muted">Prefix registration country · {info.country}</p>{/if}
            </div>
          {:else}
            <p class="text-sm text-fg-muted md:col-span-4">{specialIpLabel(ip) || 'Origin unavailable'}</p>
          {/if}
        </div>
      {/each}
    </div>
    <p class="text-[10px] text-fg-subtle text-center mt-4">Origins via Team Cymru DNS · cached for up to 24 hours. RPKI checks send the selected prefix and ASN to RIPEstat.</p>
  {/if}
</SEOToolPage>
