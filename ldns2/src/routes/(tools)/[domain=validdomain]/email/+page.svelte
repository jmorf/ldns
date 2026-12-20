<script lang="ts">
    import { onMount } from "svelte";
    import { goto } from "$app/navigation";
    import { getDomain } from "#lib/state.svelte.ts";
    import ToolPage from "#lib/components/ToolPage.svelte";
    import RefreshButton from "#lib/components/RefreshButton.svelte";
    import ShareButton from "#lib/components/ShareButton.svelte";
    import SectionHeader from "#lib/components/SectionHeader.svelte";
    import { emailSummary, mxStatus, mxExplanation, tlsRptSummary } from "@ldns/core/email-query";
    import StatStrip from "#lib/components/StatStrip.svelte";
    import CopyButton from "#lib/components/CopyButton.svelte";
    import { browser } from "$app/env";
    import SEO from "#lib/components/SEO.svelte";
    import SPFAnalyzer from "#lib/components/SPFAnalyzer.svelte";
    import SpfLookupBudget from "#lib/components/SpfLookupBudget.svelte";
    import EmailProviderDetector from "#lib/components/EmailProviderDetector.svelte";
    import DMARCAnalyzer from "#lib/components/DMARCAnalyzer.svelte";
    import MTASTSAnalyzer from "#lib/components/MTASTSAnalyzer.svelte";
    import BIMIAnalyzer from "#lib/components/BIMIAnalyzer.svelte";
    import { page } from "$app/state";
    import FaqJsonLd from "#lib/components/FaqJsonLd.svelte";
    import { generateEmailFaqJsonLd } from "#lib/utils/faqJsonLd.ts";

    const domain = getDomain();

    // Look up email records
    async function lookupEmailRecords() {
        try {
            await domain.lookupEmailRecords();
        } catch (error) {
            console.error("Email lookup error:", error);
        }
    }

    // Handle refresh
    async function handleRefresh() {
        domain.resetToolState("email");
        await lookupEmailRecords();
    }

    // Handle navigation to email sections
    function navigateToSection(sectionId: string) {
        if (browser) {
            const element = document.getElementById(sectionId);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth' });
                // Update URL hash
                void goto('#' + sectionId, { replace: true, shallow: true, state: page.state });
            }
        }
    }

    // Generate FAQ JSON-LD when email data is available
    const faqJsonLd = $derived(
        domain.toolState.email.hasData 
            ? generateEmailFaqJsonLd(domain.name, domain.toolState.email.data)
            : null
    );

    const data = $derived(domain.toolState.email.data);

    onMount(() => {
        // Auto-lookup email records when page loads if we don't have data
        if (
            domain.name &&
            domain.isValid &&
            !domain.toolState.email.hasData &&
            !domain.toolState.email.loading
        ) {
            lookupEmailRecords();
        }
        
    });
    
    // Handle hash navigation after data loads using Svelte 5 $effect
    $effect(() => {
        // Reference email data so this effect re-runs when data loads
        if (domain.toolState.email.hasData && browser && window.location.hash) {
            const hash = window.location.hash.substring(1);
            const element = document.getElementById(hash);
            if (element) {
                // Small delay to ensure DOM is fully rendered
                setTimeout(() => {
                    element.scrollIntoView({ behavior: 'smooth' });
                }, 50);
            }
        }
    });
    
</script>

<style>
    :global(html) {
        scroll-behavior: smooth;
    }
</style>

<SEO 
    title="{page.params.domain} Email Security Checker"
    description="Email security checker for {page.params.domain}. Check published MX, SPF, DMARC, MTA-STS, TLS reporting and BIMI records."
/>

<FaqJsonLd faqData={faqJsonLd} />

<ToolPage
    eyebrow="email · authentication"
    title="{domain.name} Email Security Checker"
    domainName={domain.name}
    isLoading={domain.toolState.email.loading}
    error={domain.toolState.email.error}
>
    {#snippet actions()}
        <div class="flex gap-2">
            <ShareButton />
            <RefreshButton
                onClick={handleRefresh}
                loading={domain.toolState.email.loading}
                variant="secondary"
            />
        </div>
    {/snippet}

    {#if data}
        <div class="mb-8 space-y-3" id="summary">
            <StatStrip
                cols="grid-cols-3"
                stats={emailSummary(domain.name, data).map(stat => ({
                    ...stat,
                    onclick: () => navigateToSection(stat.label === 'MX' ? 'provider' : stat.label.toLowerCase())
                }))}
            />
            {#if data.unavailable.length}
                <p class="text-warn-400 text-sm">Incomplete results. Could not check {data.unavailable.join(', ')}.</p>
            {/if}
            <div class="flex flex-wrap gap-4 text-sm">
                <a class="text-primary-400 hover:underline" href={`/${domain.name}/dkim`}>Check common DKIM selectors</a>
                {#if domain.rootDomain && domain.rootDomain !== domain.name}
                    <a class="text-primary-400 hover:underline" href={`/${domain.rootDomain}/email?ep=${domain.queryConfig.endpoint}`}>Check mail for {domain.rootDomain}</a>
                {/if}
            </div>
        </div>

        <div class="mb-8">
            <SectionHeader id="provider" title="Mail delivery" />
            {#if data.unavailable.includes('MX')}
                <p class="text-warn-400">MX lookup unavailable.</p>
            {:else if data.nonexistent}
                <p class="text-fg-muted">Domain does not exist (NXDOMAIN).</p>
            {:else}
                <p class="text-fg-muted text-sm mb-3">{mxExplanation[mxStatus(data.mx)]}</p>
                {#if data.mx.length}
                    <EmailProviderDetector mxRecords={data.mx} provider={data.provider} />
                {/if}
            {/if}
        </div>

        <div class="mb-8">
            <SectionHeader id="spf" title="SPF" />
            {#if data.unavailable.includes('SPF')}
                <p class="text-warn-400">SPF lookup unavailable.</p>
            {:else}
                <SPFAnalyzer txtRecords={data.spf} variant="detailed" />
                {#if data.spfAnalysis}
                    <div class="mt-4">
                        <SpfLookupBudget domain={domain.name} endpoint={domain.queryConfig.endpoint} record={data.spfAnalysis.raw} />
                    </div>
                {/if}
            {/if}
        </div>

        <div class="mb-8">
            <SectionHeader id="dmarc" title="DMARC" />
            {#if data.unavailable.includes('DMARC')}
                <p class="text-warn-400">DMARC policy discovery unavailable.</p>
            {:else}
                <DMARCAnalyzer domain={domain.name} lookup={data} />
            {/if}
        </div>

        <div class="mb-8">
            <SectionHeader id="tls-rpt" title="TLS reporting (TLS-RPT)" />
            {#if !data.unavailable.includes('TLS-RPT')}
                <p class="text-sm text-fg-muted break-all">{tlsRptSummary(data.tlsRpt)}</p>
                {#each data.tlsRpt as record}
                    <div class="flex items-center gap-2 text-sm mt-2">
                        <span class="font-mono break-all">{record.data}</span>
                        <CopyButton text={record.data} size="sm" variant="compact" />
                    </div>
                {/each}
            {:else}
                <p class="text-warn-400">TLS reporting lookup unavailable.</p>
            {/if}
        </div>
        {#if !data.unavailable.includes('MTA-STS')}
            <div class="mb-8">
                <SectionHeader id="mta-sts" title="MTA-STS" />
                <MTASTSAnalyzer mtaStsRecords={data.mtaSts} variant="detailed" />
            </div>
        {/if}
        {#if data.bimi.length || !data.unavailable.some(label => label.startsWith('BIMI'))}
            <div class="mb-8">
                <SectionHeader id="bimi" title="BIMI" />
                <BIMIAnalyzer bimiRecords={data.bimi} variant="detailed" />
            </div>
        {/if}
    {/if}
</ToolPage>
