<script lang="ts">
  import { extensionState } from '$lib/state/extension-state.svelte';
  import { ExternalLink } from 'lucide-svelte';

  interface Props {
    tab: 'dns' | 'rdap' | 'email' | 'server' | 'subdomains';
  }

  let { tab }: Props = $props();

  interface Action {
    label: string;
    path: string;
  }

  const ACTIONS: Record<Props['tab'], Action[]> = {
    dns: [
      { label: 'Full DNS report', path: '' },
      { label: 'A records', path: '/a' },
      { label: 'NS', path: '/ns' },
      { label: 'TXT', path: '/txt' },
      { label: 'Propagation', path: '/propagation' }
    ],
    rdap: [
      { label: 'Full RDAP report', path: '/rdap' },
      { label: 'WHOIS view', path: '/whois' }
    ],
    email: [
      { label: 'Email overview', path: '/email' },
      { label: 'MX', path: '/mx' },
      { label: 'SPF', path: '/spf' },
      { label: 'DMARC', path: '/dmarc' }
    ],
    server: [
      { label: 'Server report', path: '/server' },
      { label: 'IP', path: '/ip' },
      { label: 'Reverse DNS', path: '/reverse-dns' },
      { label: 'Security', path: '/security' }
    ],
    subdomains: [
      { label: 'Subdomain report', path: '/subdomains' }
    ]
  };

  const domain = $derived(tab === 'subdomains' ? extensionState.rootDomain || extensionState.domain : extensionState.domain);
  const search = $derived(extensionState.endpoint === 'cloudflare' ? '' : '?ep=' + extensionState.endpoint);
  const actions = $derived(ACTIONS[tab]);
</script>

{#if domain && actions.length > 0}
  <div class="pt-2 mt-1 border-t border-line">
    <p class="text-[10px] text-fg-subtle uppercase tracking-wide mb-1.5">Open on ldns.com</p>
    <div class="flex flex-wrap gap-1">
      {#each actions as action}
        <a
          href={`https://ldns.com/${encodeURIComponent(domain)}${action.path}${search}`}
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] bg-surface-2 hover:bg-surface-3 border border-line rounded-md text-fg-muted hover:text-fg transition-colors"
        >
          {action.label}
          <ExternalLink class="w-2.5 h-2.5 opacity-60" />
        </a>
      {/each}
    </div>
  </div>
{/if}
