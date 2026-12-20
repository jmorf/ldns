<script lang="ts">
    import type { DnsRecordResult } from '@ldns/core/types';
    import CopyButton from './CopyButton.svelte';

    let { mxRecords, provider }: { mxRecords: DnsRecordResult[]; provider: string } = $props();
    const sorted = $derived([...mxRecords].sort((a, b) => parseInt(a.data, 10) - parseInt(b.data, 10)));
</script>

<div class="rounded-xl border border-line bg-surface-2 px-4 text-sm divide-y divide-line">
    {#if provider}
        <p class="py-3 text-fg-muted">Likely mail provider <strong class="text-fg">{provider}</strong></p>
    {/if}
    {#each sorted as record}
        <div class="flex gap-3 items-center py-3">
            <span class="font-mono break-all flex-1">{record.data}</span>
            <span class="text-fg-muted">TTL {record.ttl}s</span>
            <CopyButton text={record.data} size="sm" variant="compact" />
        </div>
    {/each}
</div>
