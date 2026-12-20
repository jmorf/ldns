<script lang="ts">
    import { specialIpLabel } from '@ldns/core/ip';
    import DnsAnswers from '#lib/components/DnsAnswers.svelte';
    import { getDomain } from "#lib/state.svelte.ts";
    import { page } from "$app/state";
    import SEOToolPage from "#lib/components/SEOToolPage.svelte";
    import SEO from "#lib/components/SEO.svelte";
    import FaqJsonLd from "#lib/components/FaqJsonLd.svelte";
    import RefreshButton from "#lib/components/RefreshButton.svelte";
    import ShareButton from "#lib/components/ShareButton.svelte";
    import CopyButton from "#lib/components/CopyButton.svelte";
    import Badge from "#lib/components/Badge.svelte";
    import AsnInline from "#lib/components/AsnInline.svelte";
    import { IP_PAGE } from "#lib/utils/seoContent.ts";
    import { generateIpFaqJsonLd } from "#lib/utils/faqJsonLd.ts";
    import { useToolPage } from "#lib/utils/useToolPage.svelte.ts";
    import { proxy, lookupByIp, type AsnResponse } from "#lib/proxy-client.ts";

    const domain = getDomain();

    let asnByIp = $state<Record<string, AsnResponse>>({});
    const { handleRefresh } = useToolPage(async () => {
        asnByIp = {};
        const ips = await domain.lookupAddresses();
        const records = domain.toolState.dns.data;
        const results = await lookupByIp(ips, proxy.asn, domain.signal);
        if (records === domain.toolState.dns.data) asnByIp = results;
    }, 'dns');

    const aRecords = $derived(domain.toolState.dns.data?.A ?? []);
    const aaaaRecords = $derived(domain.toolState.dns.data?.AAAA ?? []);
    const families = $derived([
        { type: 'A', name: 'IPv4', records: aRecords },
        { type: 'AAAA', name: 'IPv6', records: aaaaRecords }
    ]);

    const faqJsonLd = $derived(
        domain.toolState.dns.hasData && !Object.keys(domain.dnsIssues).length
            ? generateIpFaqJsonLd(domain.name, aRecords, aaaaRecords)
            : null
    );
</script>

<SEO
    title={IP_PAGE.title(page.params.domain ?? '')}
    description={IP_PAGE.description(page.params.domain ?? '')}
/>

<FaqJsonLd faqData={faqJsonLd} />

<SEOToolPage
    config={IP_PAGE}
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

    <DnsAnswers>
        <div class="space-y-6">
            {#each families as family}
                {#if !domain.dnsIssues[family.type]}
                    <section>
                        <h3 class="text-sm font-medium text-fg-muted mb-3 flex items-center gap-2">
                            {family.name} addresses ({family.records.length})
                            <Badge text={family.type} color={family.type === 'A' ? 'blue' : 'green'} size="sm" />
                        </h3>
                        <div class="space-y-2">
                            {#each family.records as record}
                                {const special = $derived(specialIpLabel(record.data))}
                                <div class="bg-surface-2 rounded-lg p-4 border border-line space-y-2">
                                    <div class="flex items-center justify-between gap-3 flex-wrap">
                                        <span class="text-fg font-mono text-sm break-all">{record.data}</span>
                                        <div class="flex items-center gap-3 shrink-0">
                                            <span class="text-xs text-fg-subtle font-mono">TTL {record.ttl}s</span>
                                            <CopyButton text={record.data} size="sm" variant="compact" />
                                        </div>
                                    </div>
                                    {#if special}
                                        <p class="text-xs text-fg-muted">{special}</p>
                                    {:else if asnByIp[record.data]}
                                        <AsnInline info={asnByIp[record.data]} />
                                    {/if}
                                </div>
                            {:else}
                                <p class="text-sm text-fg-muted">No {family.type} records returned for {domain.name}.</p>
                            {/each}
                        </div>
                    </section>
                {/if}
            {/each}
        </div>
    </DnsAnswers>
</SEOToolPage>
