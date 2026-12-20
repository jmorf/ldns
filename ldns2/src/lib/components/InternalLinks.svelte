<script lang="ts">
    import { PAGE_LABELS, EXISTING_PAGES } from '#lib/utils/toolLinks.ts';
    import { getDomain } from '#lib/state.svelte.ts';
    import { ArrowRight } from 'lucide-svelte';

    interface Props {
        domain: string;
        currentSlug: string;
        relatedSlugs: string[];
    }

    let { domain, currentSlug, relatedSlugs }: Props = $props();

    const { queryConfig } = getDomain();
    const links = $derived(
        relatedSlugs
            .filter((slug) => slug !== currentSlug)
            .map((slug) => {
                const info = PAGE_LABELS[slug];
                if (!info) return null;
                return {
                    href: `/${domain}/${slug}`,
                    label: info.label,
                    description: info.shortDescription,
                };
            })
            .filter(Boolean) as Array<{ href: string; label: string; description: string }>
    );

    // Add links to existing tool pages that aren't the current page
    const existingLinks = $derived(
        Object.entries(EXISTING_PAGES)
            .filter(([key]) => key !== currentSlug)
            .map(([, info]) => ({
                href: `/${domain}${info.path}`,
                label: info.label,
                description: info.shortDescription,
            }))
    );
</script>

<div>
    <h3 class="text-lg font-semibold text-fg mb-4">More tools for {domain}</h3>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {#each links as link}
            <a
                href={link.href + queryConfig.search}
                class="group flex items-center gap-3 p-3 bg-surface-2 border border-line rounded-lg hover:border-primary-500 hover:bg-surface-3 transition-colors"
            >
                <div class="flex-1 min-w-0">
                    <div class="text-sm font-medium text-fg group-hover:text-primary-400 transition-colors">
                        {link.label}
                    </div>
                    <div class="text-xs text-fg-muted">{link.description}</div>
                </div>
                <ArrowRight class="w-4 h-4 text-fg-subtle group-hover:text-primary-400 flex-shrink-0 transition-colors" />
            </a>
        {/each}
        {#each existingLinks as link}
            <a
                href={link.href + queryConfig.search}
                class="group flex items-center gap-3 p-3 bg-surface-2 border border-line rounded-lg hover:border-primary-500 hover:bg-surface-3 transition-colors"
            >
                <div class="flex-1 min-w-0">
                    <div class="text-sm font-medium text-fg group-hover:text-primary-400 transition-colors">
                        {link.label}
                    </div>
                    <div class="text-xs text-fg-muted">{link.description}</div>
                </div>
                <ArrowRight class="w-4 h-4 text-fg-subtle group-hover:text-primary-400 flex-shrink-0 transition-colors" />
            </a>
        {/each}
    </div>
</div>
