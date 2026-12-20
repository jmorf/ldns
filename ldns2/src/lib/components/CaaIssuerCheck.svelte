<script lang="ts">
  import { describeIssuers, checkCaaAgainstIssuer, type CaaPolicy } from '@ldns/core/caa-check';

  let { policy, certIssuer }: { policy: CaaPolicy; certIssuer?: string | null } = $props();
  const comparison = $derived(certIssuer && policy.issue.length ? checkCaaAgainstIssuer(policy.records, certIssuer) : null);
</script>

<div class="bg-surface-2 border border-line rounded-xl p-4 space-y-2 text-sm">
  <h3 class="font-medium text-fg break-all">{policy.owner ? 'CAA policy from ' + policy.owner : 'No CAA records found through the top-level domain'}</h3>
  {#if policy.warning}
    <p class="text-warn-400">{policy.warning}</p>
  {:else}
    <p class="text-fg-muted break-words">Standard · {describeIssuers(policy.issue)}</p>
    <p class="text-fg-muted break-words">Wildcard · {describeIssuers(policy.issuewild)}</p>
    {#if comparison}
      <p class="text-xs leading-relaxed {comparison.verdict === 'not-covered' ? 'text-warn-400' : 'text-fg-subtle'}">
        Logged issuer compared with standard issuance rules. {comparison.explanation}
      </p>
    {/if}
  {/if}
</div>
