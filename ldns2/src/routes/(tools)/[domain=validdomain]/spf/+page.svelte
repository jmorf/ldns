<script lang="ts">
    import { getDomain } from "#lib/state.svelte.ts";
    import { page } from "$app/state";
    import SEOToolPage from "#lib/components/SEOToolPage.svelte";
    import SEO from "#lib/components/SEO.svelte";
    import FaqJsonLd from "#lib/components/FaqJsonLd.svelte";
    import RefreshButton from "#lib/components/RefreshButton.svelte";
    import ShareButton from "#lib/components/ShareButton.svelte";
    import CopyButton from "#lib/components/CopyButton.svelte";
    import SPFAnalyzer from "#lib/components/SPFAnalyzer.svelte";
    import SpfLookupBudget from "#lib/components/SpfLookupBudget.svelte";
    import { isSpfRecord } from '@ldns/core/parsers';
    import { SPF_PAGE } from "#lib/utils/seoContent.ts";
    import { generateSpfFaqJsonLd } from "#lib/utils/faqJsonLd.ts";
    import { useToolPage } from "#lib/utils/useToolPage.svelte.ts";

    const domain = getDomain();

    const { handleRefresh } = useToolPage(
        () => domain.lookupDnsRecordsWithToolState("TXT"),
        'dns'
    );

    const spfRecords = $derived(
        domain.toolState.dns.data?.TXT?.filter(record => isSpfRecord(record.data)) ?? []
    );

    const faqJsonLd = $derived(
        domain.toolState.dns.hasData && !domain.dnsIssues.TXT
            ? generateSpfFaqJsonLd(domain.name, { spf: spfRecords })
            : null
    );
</script>

<SEO
    title={SPF_PAGE.title(page.params.domain ?? '')}
    description={SPF_PAGE.description(page.params.domain ?? '')}
/>

<FaqJsonLd faqData={faqJsonLd} />

<SEOToolPage
    config={SPF_PAGE}
    domainName={domain.name}
    isLoading={domain.toolState.dns.loading}
    error={domain.toolState.dns.error}
>
    {#snippet actions()}
        <div class="flex gap-2">
            <ShareButton />
            <RefreshButton
                onClick={handleRefresh}
                loading={domain.toolState.dns.loading}
                variant="secondary"
            />
        </div>
    {/snippet}

    {#if domain.dnsIssues.TXT}
        <p class="text-warn-400 break-words">{domain.dnsIssues.TXT.message}</p>
    {:else if spfRecords.length > 1}
        <SPFAnalyzer txtRecords={spfRecords} />
    {:else if spfRecords.length === 1}
        <!-- Raw SPF Record -->
        <div class="bg-surface-2 border border-line rounded-xl p-4 mb-6">
            <div class="flex items-center justify-between mb-2">
                <h3 class="text-sm font-medium text-fg-muted uppercase">SPF Record</h3>
                <CopyButton text={spfRecords[0]?.data ?? ''} size="sm" variant="compact" />
            </div>
            <p class="text-fg font-mono text-sm break-all">{spfRecords[0]?.data}</p>
        </div>

        <!-- Lookup budget: the most common silent SPF failure -->
        <div class="mb-6">
            <SpfLookupBudget domain={domain.name} endpoint={domain.queryConfig.endpoint} record={spfRecords[0]?.data} />
        </div>

        <!-- SPF Analyzer -->
        <SPFAnalyzer txtRecords={spfRecords} />
    {:else if domain.toolState.dns.hasData}
        <div class="bg-surface-2 border border-line rounded-xl p-6 text-center">
            <p class="text-fg-muted">No SPF record returned for {domain.name}.</p>
        </div>
    {/if}
</SEOToolPage>
