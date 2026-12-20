<script lang="ts">
  import { getDomain } from '#lib/state.svelte.ts';
  import type { Snippet } from 'svelte';

  let { children, showAliases = true, addressOnly = false }: {
    children: Snippet;
    showAliases?: boolean;
    addressOnly?: boolean;
  } = $props();
  const domain = getDomain();
  const records = $derived(domain.toolState.dns.data);
  const changes = $derived(domain.dnsChanges);
  const aliases = $derived(showAliases ? records?.CNAME ?? [] : []);
  const diagnostics = $derived.by(() => {
    const groups = new Map<string, string[]>();
    for (const [type, issue] of Object.entries(domain.dnsIssues)) {
      const message = issue.status === 'unavailable' ? 'Unavailable · ' + issue.message : issue.message;
      groups.set(message, [...(groups.get(message) ?? []), type]);
    }
    return groups;
  });
  const count = $derived(Object.values(records ?? {}).reduce((n, rows) => n + rows.length, 0));
</script>

{#if records}
  <div class="mb-4 space-y-2 text-sm" aria-live="polite">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
      <span>{domain.queryConfig.endpointName}</span>
      {#if domain.dnsCheckedAt !== null}
        <span>Checked {new Date(domain.dnsCheckedAt).toLocaleString()}</span>
      {/if}
      {#if domain.cachedTypes.length}
        <span>Reused within TTL · {domain.cachedTypes.join(', ')}</span>
      {/if}
      <a class="text-primary-500 hover:underline" href="/{domain.name}/propagation{domain.queryConfig.search}">Compare resolvers</a>
      {#if addressOnly}
        <span>Refresh compares addresses and aliases only.</span>
      {:else if !changes}
        <span>Refresh to compare with this lookup.</span>
      {/if}
    </div>
    {#each diagnostics as [message, types]}
      <p class="text-warn-400 break-words">{types.join(', ')} · {message}</p>
    {/each}
    {#each aliases as alias}
      <p class="font-mono text-xs break-all text-fg-muted">CNAME · {alias.owner ?? domain.name} → {alias.data}</p>
    {/each}
    {#if changes}
      {#if changes.added.length || changes.removed.length}
        <div class="rounded-xl border border-line bg-surface-2 p-4 space-y-2">
          <h3 class="font-medium text-fg">Changes since the last successful answers</h3>
          {#each ['added', 'removed'] as action}
            {#each action === 'added' ? changes.added : changes.removed as row}
              <div class="flex items-baseline gap-3">
                <span class={action === 'added' ? 'text-ok-400' : 'text-bad-400'}>{action === 'added' ? 'Added' : 'Removed'}</span>
                <span class="font-mono text-xs break-all">{row.type} {row.owner ?? domain.name} · {row.data}</span>
              </div>
            {/each}
          {/each}
        </div>
      {:else}
        <p class="text-xs text-fg-muted">No changes in comparable records. TTL changes are ignored.</p>
      {/if}
    {/if}
  </div>

  {#if count > aliases.length || !diagnostics.size}
    {#if changes && (changes.added.length || changes.removed.length) && count > changes.added.length}
      <details>
        <summary class="cursor-pointer mb-3 text-sm text-fg-muted">
          Show all current records ({count})
        </summary>
        {@render children()}
      </details>
    {:else}
      {@render children()}
    {/if}
  {/if}
{/if}
