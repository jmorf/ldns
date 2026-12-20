<script lang="ts">
  import { extensionState } from '$lib/state/extension-state.svelte';
  import LoadingState from './LoadingState.svelte';
  import ErrorState from './ErrorState.svelte';
  import RecordCard from './RecordCard.svelte';
  import PropagationResults from './PropagationResults.svelte';
  import EmptyState from './EmptyState.svelte';
  import RefreshButton from './RefreshButton.svelte';
  import QuickActions from './QuickActions.svelte';
  import { RECORD_TYPE_ORDER } from '@ldns/core/constants';
  import { caaPolicy as parseCaa, describeIssuers } from '@ldns/core/caa-check';
  import { cn } from '$lib/utils/cn';

  const filters = [
    { id: 'all', label: 'All' },
    { id: 'ip', label: 'A/AAAA' },
    { id: 'mx', label: 'MX' },
    { id: 'txt', label: 'TXT' },
    { id: 'ns', label: 'NS' },
    { id: 'other', label: 'Other' }
  ];

  let activeFilter = $state('all');
  const ptrResults = $derived(extensionState.ptrState.data ?? {});

  const filterMap: Record<string, string[]> = {
    all: [],
    ip: ['A', 'AAAA'],
    mx: ['MX'],
    txt: ['TXT'],
    ns: ['NS', 'SOA'],
    other: ['CNAME', 'CAA', 'DNSKEY', 'HTTPS', 'SRV', 'DS']
  };

  function getFilteredRecords() {
    const data = extensionState.dnsState.data;
    if (!data) return [];

    const result: { type: string; records: typeof data[string] }[] = [];
    const allowedTypes = filterMap[activeFilter];

    for (const type of RECORD_TYPE_ORDER) {
      if (data[type] && data[type].length > 0) {
        if (activeFilter === 'all' || allowedTypes.includes(type)) {
          result.push({ type, records: data[type] });
        }
      }
    }
    for (const [type, records] of Object.entries(data)) {
      if (!RECORD_TYPE_ORDER.includes(type) && records.length > 0) {
        if (activeFilter === 'all' || activeFilter === 'other' || allowedTypes.includes(type)) {
          result.push({ type, records });
        }
      }
    }
    return result;
  }

  const filteredRecords = $derived(getFilteredRecords());
  const changes = $derived(extensionState.dnsChanges);
  const issues = $derived(Object.entries(extensionState.dnsIssues));
  const hasChanges = $derived(changes && (changes.added.length || changes.removed.length));
  const caaPolicy = $derived(extensionState.caaPolicy);
  const visibleIssues = $derived(issues.filter(([type]) => activeFilter === 'all' || filterMap[activeFilter].includes(type)));
  const failures = $derived(visibleIssues.filter(([, issue]) => issue.status === 'unavailable'));
  const missing = $derived(visibleIssues.find(([, issue]) => issue.status === 'nxdomain')?.[1]);

  function getFilterRecordTypes(): string[] | null {
    if (activeFilter === 'all') return null;
    return filterMap[activeFilter] || null;
  }

  function togglePropagation() {
    extensionState.propagationMode = !extensionState.propagationMode;
    if (extensionState.propagationMode) void extensionState.loadTab('propagation');
  }

  const compareFilterTypes = $derived(getFilterRecordTypes());
  const asnResults = $derived(extensionState.asnState.data ?? {});
  const caaCheck = $derived(extensionState.caaCheckState.data);
  const exact = $derived(extensionState.dnsState.data?.CAA);
  const policy = $derived(exact?.length
    ? parseCaa(exact[0].owner ?? extensionState.domain, exact.map(r => r.data))
    : caaPolicy.data);
</script>

<div class="space-y-2.5">
  {#if extensionState.dnsState.loading}
    <LoadingState message="Looking up DNS records…" />
  {:else if extensionState.dnsState.error && !extensionState.dnsState.hasData}
    <ErrorState
      message={extensionState.dnsState.error}
      service="the DNS resolver"
      onRetry={() => extensionState.loadTab('dns', true)}
    />
  {:else if extensionState.dnsState.hasData}
    <!-- Propagation toggle + Filter chips -->
    <div class="flex flex-wrap items-center gap-1.5 pb-2 border-b border-line">
      <button
        onclick={togglePropagation}
        class={cn(
          'flex items-center gap-1.5 px-2 py-0.5 text-[11px] rounded-lg transition-colors',
          extensionState.propagationMode
            ? 'bg-primary-500/15 text-primary-400 border border-primary-500/30'
            : 'bg-surface-2 text-fg-muted border border-line hover:bg-surface-3'
        )}
        aria-pressed={extensionState.propagationMode}
      >
        <span
          class={cn(
            'w-6 h-3 rounded-full relative transition-colors',
            extensionState.propagationMode ? 'bg-primary-500' : 'bg-fg-subtle/40'
          )}
        >
          <span
            class={cn(
              'absolute top-0.5 w-2 h-2 rounded-full bg-white transition-all',
              extensionState.propagationMode ? 'left-3.5' : 'left-0.5'
            )}
          ></span>
        </span>
        <span>Compare</span>
      </button>
      <div class="w-px h-4 bg-line self-center"></div>
      {#each filters as filter}
        <button
          onclick={() => (activeFilter = filter.id)}
          class={cn(
            'px-2 py-0.5 text-[11px] rounded-lg transition-colors',
            activeFilter === filter.id
              ? 'bg-primary-500/15 text-primary-400 border border-primary-500/30'
              : 'bg-surface-2 text-fg-muted border border-line hover:bg-surface-3 hover:text-fg'
          )}
        >
          {filter.label}
        </button>
      {/each}
      <div class="ml-auto">
        <RefreshButton
          onClick={() => extensionState.loadTab(extensionState.propagationMode ? 'propagation' : 'dns', true)}
          loading={extensionState.propagationMode ? extensionState.propagationState.loading : extensionState.dnsState.loading}
        />
      </div>
    </div>

    {#if extensionState.propagationMode}
      <PropagationResults filterTypes={compareFilterTypes} />
    {:else}
      {#if extensionState.dnsState.error}
        <p role="alert" class="text-xs text-warn-400">Refresh failed. Showing the previous answer. {extensionState.dnsState.error}</p>
      {/if}
      <div class="text-[10px] text-fg-subtle flex items-center justify-between">
        <span>Checked {new Date(extensionState.dnsCheckedAt).toLocaleTimeString()}</span>
        {#if (activeFilter === 'all' || activeFilter === 'other') && !extensionState.dnsIssues.CAA && !extensionState.dnsState.data?.CAA?.length && !caaPolicy.data}
          <button class="text-primary-400" disabled={caaPolicy.loading} onclick={() => extensionState.checkParentCaa()}>
            {caaPolicy.loading ? 'Checking CAA…' : 'Check parent CAA'}
          </button>
        {/if}
      </div>
      {#if caaPolicy.error}
        <p class="text-xs text-warn-400">Parent CAA unavailable. {caaPolicy.error}</p>
      {:else if policy && (activeFilter === 'all' || activeFilter === 'other')}
        <div class="card p-2 text-xs break-all">
          {#if policy.owner}
            <p>{exact?.length ? 'CAA from' : 'CAA inherited from'} {policy.owner}</p>
            {#if policy.warning}
              <p class="text-warn-400">{policy.warning}</p>
            {:else}
              <p class="text-fg-muted">Standard · {describeIssuers(policy.issue)}</p>
              <p class="text-fg-muted">Wildcard · {describeIssuers(policy.issuewild)}</p>
              {#if caaCheck?.rawIssuer && policy.issue.length}
                <p class={caaCheck.verdict === 'not-covered' ? 'text-warn-400' : 'text-fg-muted'}>
                  Logged issuer compared with standard issuance rules. {caaCheck.explanation}
                </p>
              {/if}
            {/if}
          {:else}
            <p>No inherited CAA records found.</p>
          {/if}
        </div>
      {/if}
      {#if missing}<p class="text-xs text-fg-muted">{missing.message}</p>{/if}
      {#each failures as [type, issue]}
        <p class="text-xs text-warn-400 break-words">{type} unavailable. {issue.message}</p>
      {/each}
      {#if changes && hasChanges}
        <div class="text-xs rounded-lg border border-line p-2 space-y-1" role="status">
          <p class="font-medium">Since last lookup · {changes.added.length} added · {changes.removed.length} removed</p>
          {#each changes.added as row}
            <p class="text-ok-400 break-all font-mono">+ {row.type} {row.owner && row.owner !== extensionState.domain ? row.owner : ''} {row.data}</p>
          {/each}
          {#each changes.removed as row}
            <p class="text-bad-400 break-all font-mono">− {row.type} {row.owner && row.owner !== extensionState.domain ? row.owner : ''} {row.data}</p>
          {/each}
        </div>
        {#if filteredRecords.length}
          <details><summary class="text-xs text-fg-muted cursor-pointer mb-2">Show current records</summary>{@render cards()}</details>
        {/if}
      {:else}
        {#if changes && !issues.length}<p class="text-xs text-fg-muted" role="status">No changes since last lookup.</p>{/if}
        {#if filteredRecords.length}
          {@render cards()}
        {:else if !visibleIssues.length}
          <p class="text-xs text-center py-6 text-fg-subtle">No matching records found.</p>
        {/if}
      {/if}
    {/if}
  {:else}
    <EmptyState title="DNS records" hint="Enter a domain to look up records." />
  {/if}

  {#if extensionState.dnsState.hasData}
    <QuickActions tab="dns" />
  {/if}
</div>

{#snippet cards()}
  <div class="space-y-2">
    {#each filteredRecords as { type, records }}
      <RecordCard {type} {records} {ptrResults} ptrLoading={extensionState.ptrState.loading} {asnResults} domain={extensionState.domain} />
    {/each}
  </div>
{/snippet}
