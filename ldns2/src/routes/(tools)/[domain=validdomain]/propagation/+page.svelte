<script lang="ts">
    import { getDomain } from "#lib/state.svelte.ts";
    import { page } from "$app/state";
    import SEOToolPage from "#lib/components/SEOToolPage.svelte";
    import SEO from "#lib/components/SEO.svelte";
    import RefreshButton from "#lib/components/RefreshButton.svelte";
    import ShareButton from "#lib/components/ShareButton.svelte";
    import { PROPAGATION_PAGE } from "#lib/utils/seoContent.ts";
    import { useToolPage } from "#lib/utils/useToolPage.svelte.ts";
    import { compareDns, ALL_ENDPOINTS as endpoints, DNS_ENDPOINTS, RECORD_TYPE_ORDER } from '@ldns/core';

    const domain = getDomain();

    const { handleRefresh } = useToolPage(force => domain.lookupPropagation(force), 'propagation');
    const report = $derived(domain.toolState.propagation.data);
    const types = $derived(RECORD_TYPE_ORDER.filter(type =>
        endpoints.some(ep => report?.results[ep]?.[type] || report?.issues[ep]?.[type])
    ));
</script>

<SEO
    title={PROPAGATION_PAGE.title(page.params.domain ?? '')}
    description={PROPAGATION_PAGE.description(page.params.domain ?? '')}
/>

<SEOToolPage
    config={PROPAGATION_PAGE}
    domainName={domain.name}
    isLoading={domain.toolState.propagation.loading}
    error={domain.toolState.propagation.error}
>
    {#snippet actions()}
        <div class="flex gap-2">
            <ShareButton />
            <RefreshButton
                onClick={handleRefresh}
                loading={domain.toolState.propagation.loading}
                variant="secondary"
            />
        </div>
    {/snippet}

    {#if report}
        <div class="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-fg-muted">
            {#each report.latencies as timing}
                <span>{DNS_ENDPOINTS[timing.endpoint].name} · {timing.ms === null ? 'Unavailable' : timing.ms + ' ms'}</span>
            {/each}
        </div>
        <div class="space-y-4">
            {#each types as type}
                {const check = $derived(compareDns(report.results, report.issues, type))}
                <section class="bg-surface-2 rounded-lg overflow-hidden border {check.mismatch ? 'border-warn-500/50' : 'border-line'}">
                    <div class="px-4 py-3 bg-surface flex flex-wrap gap-2 items-center justify-between">
                        <h3 class="text-sm font-medium text-fg">{type} records</h3>
                        <span class="text-xs {check.mismatch ? 'text-warn-400' : 'text-fg-muted'}">{check.summary}</span>
                    </div>
                    <div class="grid sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-line">
                        {#each endpoints as ep}
                            {const issue = $derived(report.issues[ep]?.[type])}
                            <div class="p-4 min-w-0">
                                <p class="text-xs text-fg-muted mb-2">{DNS_ENDPOINTS[ep].name}</p>
                                {#if !check.available.includes(ep)}
                                    <p class="text-sm text-warn-400">Unavailable</p>
                                    {#if issue}<p class="text-xs text-fg-muted break-words">{issue.message}</p>{/if}
                                {:else if issue?.status === 'nxdomain'}
                                    <p class="text-sm text-fg-muted break-words">{issue.message}</p>
                                {:else}
                                    {#each report.results[ep]?.[type] ?? [] as record}
                                        <div class="mb-2 last:mb-0">
                                            {#if record.owner && record.owner !== domain.name}
                                                <p class="text-xs text-fg-muted break-all">Owner · {record.owner}</p>
                                            {/if}
                                            <p class="text-sm text-fg font-mono break-all">{record.data}</p>
                                            <p class="text-xs text-fg-muted">TTL {record.ttl}s</p>
                                        </div>
                                    {:else}
                                        <p class="text-sm text-fg-subtle">No {type} records returned</p>
                                    {/each}
                                {/if}
                            </div>
                        {/each}
                    </div>
                </section>
            {/each}
        </div>
    {/if}
</SEOToolPage>
