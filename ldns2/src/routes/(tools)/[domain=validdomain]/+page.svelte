<script lang="ts">
  import { getDomain } from "#lib/state.svelte.ts";
  import { onMount } from "svelte";
  import { useToolPage } from "#lib/utils/useToolPage.svelte.ts";
  import { goto } from "$app/navigation";
  import DnsAnswers from "#lib/components/DnsAnswers.svelte";
  import DnsTable from "#lib/components/DnsTable.svelte";
  import ToolPage from "#lib/components/ToolPage.svelte";
  import RefreshButton from "#lib/components/RefreshButton.svelte";
  import ShareButton from "#lib/components/ShareButton.svelte";
  import SEO from "#lib/components/SEO.svelte";
  import EndpointSelector from "#lib/components/EndpointSelector.svelte";
  import { page } from "$app/state";
  import FaqJsonLd from "#lib/components/FaqJsonLd.svelte";
  import { generateDnsFaqJsonLd } from "#lib/utils/faqJsonLd.ts";
  import RelatedDomains from "#lib/components/RelatedDomains.svelte";
  import InternalLinks from "#lib/components/InternalLinks.svelte";
  import { ALL_PAGE_SLUGS } from "#lib/utils/toolLinks.ts";

  const domain = getDomain();

  // State for DNS record filtering
  let currentFilter = $state("ALL");

  // Generate FAQ JSON-LD when DNS data is available
  const faqJsonLd = $derived(
    domain.toolState.dns.hasData && !Object.keys(domain.dnsIssues).length
      ? generateDnsFaqJsonLd(domain.name, domain.toolState.dns.data)
      : null
  );

  // Handle filter changes from both micro cards and filter chips
  function handleFilterChange(newFilter: string) {
    currentFilter = newFilter;
    const url = new URL(window.location.href);
    url.hash = newFilter === 'ALL' ? '' : newFilter.toLowerCase();
    void goto(url, { replace: true, shallow: true, state: page.state });
  }

  function handleHashNavigation() {
    const hash = window.location.hash.slice(1).toUpperCase();
    currentFilter = hash && domain.toolState.dns.data?.[hash]?.length ? hash : 'ALL';
  }

  const { handleRefresh } = useToolPage(() => domain.lookupDnsRecordsWithToolState(), 'dns');

  onMount(() => {
    window.addEventListener('hashchange', handleHashNavigation);
    return () => window.removeEventListener('hashchange', handleHashNavigation);
  });

  $effect(() => {
    if (domain.toolState.dns.hasData) handleHashNavigation();
  });
</script>

<SEO 
  title="{page.params.domain} DNS Lookup"
  description="DNS lookup for {page.params.domain}. View A, AAAA, MX, TXT, NS, CNAME, SOA and other DNS record types in real time with this free DNS lookup tool."
/>

<FaqJsonLd faqData={faqJsonLd} />

<ToolPage
  eyebrow="dns · common records"
  title="{domain.name} DNS Lookup"
  domainName={domain.name}
  isLoading={domain.toolState.dns.loading}
  error={domain.toolState.dns.error}
>
  {#snippet actions()}
    <div class="flex items-center gap-3">
      <EndpointSelector />
      <div class="flex gap-2">
        <ShareButton />
        <RefreshButton
          onClick={handleRefresh}
          loading={domain.toolState.dns.loading}
          variant="secondary"
        />
      </div>
    </div>
  {/snippet}

  <!-- Content is only shown when not loading and has data -->
  {#if domain.toolState.dns.hasData}
    <!-- DNS records: the table's filter chips carry the per-type counts,
         so no separate summary block above it -->
    <div class="mb-8" id="dns-records">
      <DnsAnswers>
        <DnsTable filterType={currentFilter} onFilterChange={handleFilterChange} />
      </DnsAnswers>
    </div>

    <!-- Related Tools Section -->
    <div class="mb-8">
      <InternalLinks
        domain={page.params.domain ?? ''}
        currentSlug="dns"
        relatedSlugs={ALL_PAGE_SLUGS}
      />
    </div>

    <!-- Related Domains Section -->
    {#key page.params.domain}
      <RelatedDomains domain={page.params.domain ?? ''} />
    {/key}
  {/if}
</ToolPage>
