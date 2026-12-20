<script lang="ts">
  import { specialIpLabel } from '@ldns/core/ip';
  import { getDomain } from '#lib/state.svelte.ts';
  import { useToolPage } from '#lib/utils/useToolPage.svelte.ts';
  import { page } from '$app/state';
  import { proxy, lookupByIp, type GeoResponse } from '#lib/proxy-client.ts';
  import SEOToolPage from '#lib/components/SEOToolPage.svelte';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import ShareButton from '#lib/components/ShareButton.svelte';
  import SkeletonRows from '#lib/components/SkeletonRows.svelte';
  import SEO from '#lib/components/SEO.svelte';
  import { GEO_PAGE } from '#lib/utils/seoContent.ts';

  const domain = getDomain();

  let ips = $state<string[]>([]);
  let results = $state<Record<string, GeoResponse>>({});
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
      results = await lookupByIp(ips, proxy.geo, domain.signal, force);
    }
    loading = false;
  }, 'dns');
</script>

<SEO title="{page.params.domain} IP Geolocation" description="Approximate location, ISP, and ASN for every IP returned by {page.params.domain}." />

<SEOToolPage
  config={GEO_PAGE}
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
  {:else}
    <div class="space-y-4">
      {#each ips as ip}
        {const info = $derived(results[ip])}
        <div class="bg-surface border border-line rounded-xl p-4">
          <div class="flex items-center justify-between mb-3">
            <p class="font-mono text-sm text-fg">{ip}</p>
            {#if info?.ok}
              <span class="text-[11px] text-fg-muted">{[info.city || info.region, info.country].filter(Boolean).join(', ')}</span>
            {/if}
          </div>
          {#if info?.ok}
            <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              <div><p class="text-[10px] uppercase tracking-wider text-fg-subtle">Country</p><p class="text-fg mt-0.5">{info.country} <span class="text-[11px] text-fg-subtle font-mono">{info.countryCode}</span></p></div>
              <div><p class="text-[10px] uppercase tracking-wider text-fg-subtle">Region</p><p class="text-fg mt-0.5">{info.region || 'Unknown'}</p></div>
              <div><p class="text-[10px] uppercase tracking-wider text-fg-subtle">City</p><p class="text-fg mt-0.5">{info.city || 'Unknown'}</p></div>
              <div><p class="text-[10px] uppercase tracking-wider text-fg-subtle">Timezone</p><p class="text-fg mt-0.5 font-mono text-xs">{info.timezone ?? 'Unknown'}</p></div>
              {#if info.org}<div class="md:col-span-2"><p class="text-[10px] uppercase tracking-wider text-fg-subtle">Organization</p><p class="text-fg mt-0.5">{info.org}</p></div>{/if}
              {#if info.isp}<div class="md:col-span-2"><p class="text-[10px] uppercase tracking-wider text-fg-subtle">ISP</p><p class="text-fg mt-0.5">{info.isp}</p></div>{/if}
            </div>
            {#if Number.isFinite(info.lat) && Number.isFinite(info.lon)}
              <a class="block mt-3 text-[11px] text-primary-400 hover:underline" href={`https://www.openstreetmap.org/?mlat=${Number(info.lat)}&mlon=${Number(info.lon)}#map=10/${Number(info.lat)}/${Number(info.lon)}`} target="_blank" rel="noopener noreferrer">View on OpenStreetMap →</a>
            {/if}
          {:else}
            <p class="text-sm text-fg-muted">{info?.error || specialIpLabel(ip) || 'Location unavailable'}</p>
          {/if}
        </div>
      {/each}
      <p class="text-[10px] text-fg-subtle text-center">Approximate IP location via ipwho.is. CDN and anycast addresses may show a network edge.</p>
    </div>
  {/if}
</SEOToolPage>
