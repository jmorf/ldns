<script lang="ts">
  import { page } from '$app/state';
  import { onDestroy } from 'svelte';
  import { DomainName, setDomain } from '#lib/state.svelte.ts';

  let { children } = $props();

  const domain = setDomain(new DomainName(page.params.domain!.toLowerCase(), page.url.searchParams.get('ep')));
  onDestroy(() => domain.cancel());
</script>

{@render children()}
