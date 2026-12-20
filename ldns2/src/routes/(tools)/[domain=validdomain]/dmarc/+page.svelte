<script lang="ts">
    import { getDomain } from "#lib/state.svelte.ts";
    import { page } from "$app/state";
    import SEOToolPage from "#lib/components/SEOToolPage.svelte";
    import SEO from "#lib/components/SEO.svelte";
    import FaqJsonLd from "#lib/components/FaqJsonLd.svelte";
    import RefreshButton from "#lib/components/RefreshButton.svelte";
    import ShareButton from "#lib/components/ShareButton.svelte";
    import { queryDmarc } from "@ldns/core/email-query";
    import type { DmarcLookup } from "@ldns/core/types";
    import DMARCAnalyzer from "#lib/components/DMARCAnalyzer.svelte";
    import { DMARC_PAGE } from "#lib/utils/seoContent.ts";
    import { generateDmarcFaqJsonLd } from "#lib/utils/faqJsonLd.ts";
    const domain = getDomain();
    let result = $state.raw<DmarcLookup | null>(null);
    let error = $state('');
    let refresh = $state(0);

    $effect(() => {
        const controller = new AbortController();
        result = null;
        error = '';
        queryDmarc(domain.name, domain.queryConfig.endpoint, controller.signal, refresh > 0)
            .then(data => { if (!controller.signal.aborted) result = data; })
            .catch(() => { if (!controller.signal.aborted) error = 'Could not complete DMARC policy discovery.'; });
        return () => controller.abort();
    });

    const faqJsonLd = $derived(result ? generateDmarcFaqJsonLd(domain.name, result) : null);
</script>

<SEO
    title={DMARC_PAGE.title(page.params.domain ?? '')}
    description={DMARC_PAGE.description(page.params.domain ?? '')}
/>

<FaqJsonLd faqData={faqJsonLd} />

<SEOToolPage
    config={DMARC_PAGE}
    domainName={domain.name}
    isLoading={!result && !error}
    {error}
>
    {#snippet actions()}
        <div class="flex gap-2">
            <ShareButton />
            <RefreshButton
                onClick={() => { refresh++; }}
                loading={!result && !error}
                variant="secondary"
            />
        </div>
    {/snippet}

    {#if result}
        <DMARCAnalyzer domain={domain.name} lookup={result} />
    {/if}
</SEOToolPage>
