<script lang="ts">
  import type { DmarcLookup } from '@ldns/core/types';
  import { inheritedDmarc } from '@ldns/core/email-query';
  import { dmarcRequest } from '@ldns/core/parsers';
  import CopyButton from './CopyButton.svelte';

  let { domain, lookup }: { domain: string; lookup: DmarcLookup } = $props();
  const analysis = $derived(lookup.dmarcAnalysis);
  const inherited = $derived(inheritedDmarc(domain, lookup));
  const labels: Record<string, string> = {
    v: 'Version', p: 'Published policy', sp: 'Existing subdomains', np: 'Nonexistent subdomains',
    t: 'Testing mode', pct: 'Legacy percentage, retired by RFC 9989',
    rua: 'Aggregate reports', ruf: 'Failure reports', fo: 'Failure reporting options',
    adkim: 'DKIM alignment', aspf: 'SPF alignment', psd: 'Public suffix flag'
  };
</script>

<div class="rounded-xl border border-line bg-surface-2 p-4 space-y-4 text-sm">
  {#each lookup.dmarcConflicts as source}
    <p class="text-bad-400">Multiple DMARC records at _dmarc.{source}. Receivers discard that set.</p>
  {/each}
  {#if analysis}
    <p class="font-medium break-all">
      {inherited ? 'Inherited from' : 'Published at'} _dmarc.{lookup.dmarcSource}
    </p>
    {#each analysis.issues as issue}
      <p class="text-warn-400">{issue}</p>
    {/each}
    {#if !analysis.issues.length}
      {const request = $derived(dmarcRequest(analysis, inherited, lookup.nonexistent))}
      <p class="text-fg-muted">
        {#if analysis.testing}<strong class="text-warn-400">Testing (t=y).</strong>{/if}
        {request === 'none' ? 'Monitoring only' : `Requested action for DMARC failures is ${request}`}{inherited ? lookup.nonexistent ? ' for nonexistent subdomains' : ' for existing subdomains' : ''}.
        {#if inherited && !lookup.nonexistent && analysis.tags.np}For nonexistent subdomains the published policy is {analysis.tags.np}.{/if}
      </p>
    {/if}
    <dl class="divide-y divide-line">
      {#each Object.entries(analysis.tags) as [tag, value]}
        <div class="grid sm:grid-cols-2 gap-1 py-2">
          <dt class="text-fg-muted">{labels[tag] ?? 'Additional tag'}</dt>
          <dd class="font-mono break-all">{tag}={value}</dd>
        </div>
      {/each}
    </dl>
  {:else if !lookup.dmarcConflicts.length}
    <p class="text-fg-muted">No DMARC policy found for {domain} or its checked parent domains.</p>
  {/if}
  {#each lookup.dmarc as record}
    <div class="flex gap-3 items-start justify-between">
      <p class="font-mono break-all">{record.data}</p>
      <span class="text-fg-muted shrink-0">{record.ttl}s</span>
      <CopyButton text={record.data} size="sm" variant="compact" />
    </div>
  {/each}
</div>
