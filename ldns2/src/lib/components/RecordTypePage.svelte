<script lang="ts">
  import DnsAnswers from '#lib/components/DnsAnswers.svelte';
  import { getDomain, type DnsRecordResult } from '#lib/state.svelte.ts';
  import { useToolPage } from '#lib/utils/useToolPage.svelte.ts';
  import FaqJsonLd from './FaqJsonLd.svelte';
  import type { FaqPage } from '#lib/utils/faqJsonLd.ts';
  import SEOToolPage from './SEOToolPage.svelte';
  import RefreshButton from './RefreshButton.svelte';
  import ShareButton from './ShareButton.svelte';
  import CopyButton from './CopyButton.svelte';
  import SEO from './SEO.svelte';
  import type { SEOPageConfig } from '#lib/utils/seoContent.ts';

  const domain = getDomain();

  interface Props {
    config: SEOPageConfig;
    faq?: (name: string, records: DnsRecordResult[]) => FaqPage | null;
  }
  let { config, faq }: Props = $props();
  const recordType = $derived(config.recordType ?? config.slug.toUpperCase());
  const { handleRefresh } = useToolPage(() => domain.lookupDnsRecordsWithToolState(recordType), 'dns');
  const records = $derived(domain.toolState.dns.data?.[recordType] ?? []);
</script>

<SEO title={config.title(domain.name)} description={config.description(domain.name)} />
{#if faq && domain.toolState.dns.hasData && !domain.dnsIssues[recordType]}
  <FaqJsonLd faqData={faq(domain.name, records)} />
{/if}

<SEOToolPage
  {config}
  domainName={domain.name}
  isLoading={domain.toolState.dns.loading}
  error={domain.toolState.dns.error}
>
  {#snippet actions()}
    <ShareButton />
    <RefreshButton onClick={handleRefresh} loading={domain.toolState.dns.loading} variant="secondary" />
  {/snippet}

  <DnsAnswers showAliases={recordType !== 'CNAME'}>
    {#if records.length > 0}
      <div class="bg-surface border border-line rounded-xl divide-y divide-line">
        {#each records as record}
          <div class="p-4 flex items-start justify-between gap-3 hover:bg-surface-2/50 transition-colors">
            <div class="flex-1 min-w-0">
              {#if record.owner && record.owner !== domain.name}
                <p class="text-xs text-fg-muted break-all">Owner · {record.owner}</p>
              {/if}
              <p class="font-mono text-sm text-fg break-all">{record.data}</p>
              <p class="text-[11px] text-fg-subtle mt-1">TTL <span class="font-mono tabular-nums text-fg-muted">{record.ttl}s</span></p>
            </div>
            <CopyButton text={record.data} size="sm" variant="compact" />
          </div>
        {/each}
      </div>
    {:else}
      <div class="bg-surface border border-line rounded-xl p-8 text-center">
        <p class="text-sm text-fg-muted">No {recordType} records returned for {domain.name}.</p>
      </div>
    {/if}
  </DnsAnswers>
</SEOToolPage>
