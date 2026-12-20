<script lang="ts">
    import { ChevronRight } from 'lucide-svelte';
    import { parseDomain } from '@ldns/core/domain-parser';

    interface Props {
        domain: string;
    }

    let { domain }: Props = $props();

    const domainParts = $derived.by(() => {
        const { rootDomain, subdomain } = parseDomain(domain);
        const parts = [rootDomain];
        if (subdomain) {
            for (const label of subdomain.split('.').reverse()) {
                parts.push(label + '.' + parts[parts.length - 1]);
            }
        }
        return parts;
    });
    const showBreadcrumb = $derived(domainParts.length > 1);
</script>

{#if showBreadcrumb}
    <nav aria-label="Breadcrumb" class="hidden sm:inline-flex">
        <ol class="inline-flex items-center">
            {#each domainParts as part, index}
                <li class="inline-flex items-center">
                    {#if index > 0}
                        <ChevronRight class="w-3 h-3 mx-2 text-fg-subtle" />
                    {/if}
                    {#if index < domainParts.length - 1}
                        <a
                            href="/{part}"
                            class="text-fg-muted hover:text-primary-400 transition-colors text-sm"
                            data-sveltekit-preload-data="false"
                        >
                            {index === 0 ? part : part.split('.')[0]}
                        </a>
                    {:else}
                        <span class="text-fg-muted font-medium text-sm">
                            {index === 0 ? part : part.split('.')[0]}
                        </span>
                    {/if}
                </li>
            {/each}
        </ol>
    </nav>
{/if}