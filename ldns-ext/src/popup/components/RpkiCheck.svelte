<script lang="ts">
  import { onDestroy } from 'svelte';
  import { checkRpki } from '@ldns/core/rpki';

  let { asn, prefix }: { asn: number; prefix: string } = $props();
  let result = $state<Promise<string>>();
  const controller = new AbortController();
  onDestroy(() => controller.abort());
</script>

<div class="text-xs text-fg-muted mt-1">
  {#if result}
    {#await result}
      Checking AS{asn} with RIPEstat…
    {:then message}
      RIPEstat · AS{asn} · {message}
    {:catch}
      RIPEstat unavailable.
      <button type="button" class="text-primary-400 hover:underline" onclick={() => result = undefined}>Reset</button>
    {/await}
  {:else}
    <button type="button" class="text-primary-400 hover:underline" onclick={() => result = checkRpki(asn, prefix, controller.signal)}>
      Check RPKI with RIPEstat · AS{asn} · {prefix}
    </button>
  {/if}
</div>
