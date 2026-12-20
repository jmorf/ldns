<script lang="ts">
  import { checkDnssec, type DnssecCheck } from '@ldns/core/dnssec-check';
  import type { DnsEndpoint } from '@ldns/core/types';
  import { ShieldCheck, ShieldAlert, ShieldOff } from 'lucide-svelte';

  interface Props {
    domain: string;
    endpoint: DnsEndpoint;
  }

  let { domain, endpoint }: Props = $props();

  let result = $state<DnssecCheck | null>(null);
  let loading = $state(false);

  $effect(() => {
    const d = domain;
    if (!d) {
      result = null;
      return;
    }
    loading = true;
    result = null;
    const controller = new AbortController();
    checkDnssec(d, endpoint, controller.signal)
      .then((r) => {
        if (!controller.signal.aborted) result = r;
      })
      .catch(() => {
        if (!controller.signal.aborted) result = null;
      })
      .finally(() => {
        if (!controller.signal.aborted) loading = false;
      });
    return () => {
      controller.abort();
    };
  });
</script>

<div class="bg-surface-2 border border-line rounded-xl p-4">
  <h3 class="text-sm font-medium text-fg mb-2">DNSSEC validation</h3>

  {#if loading}
    <p class="text-xs text-fg-subtle">Checking the chain of trust…</p>
  {:else if result}
    <p class="text-xs text-fg-subtle mb-2">{result.domain} · {result.resolver}</p>
    <div class="flex items-start gap-2">
      {#if result.status === 'secure'}
        <ShieldCheck class="w-4 h-4 text-ok-400 shrink-0 mt-0.5" />
        <div>
          <p class="text-sm text-ok-400 font-medium">Authenticated answer</p>
          <p class="text-xs text-fg-muted mt-0.5 leading-relaxed">{result.explanation}</p>
        </div>
      {:else if result.status === 'bogus'}
        <ShieldAlert class="w-4 h-4 text-bad-400 shrink-0 mt-0.5" />
        <div>
          <p class="text-sm text-bad-400 font-medium">Possible DNSSEC failure</p>
          <p class="text-xs text-fg-muted mt-0.5 leading-relaxed">{result.explanation}</p>
        </div>
      {:else if result.status === 'insecure'}
        <ShieldOff class="w-4 h-4 text-fg-subtle shrink-0 mt-0.5" />
        <div>
          <p class="text-sm text-fg-muted font-medium">Not authenticated</p>
          <p class="text-xs text-fg-muted mt-0.5 leading-relaxed">{result.explanation}</p>
        </div>
      {:else}
        <ShieldOff class="w-4 h-4 text-fg-subtle shrink-0 mt-0.5" />
        <p class="text-xs text-fg-muted">{result.explanation}</p>
      {/if}
    </div>
  {/if}
</div>
