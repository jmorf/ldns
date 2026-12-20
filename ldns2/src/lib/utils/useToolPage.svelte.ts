import { getDomain } from '#lib/state.svelte.ts';
import { onMount } from 'svelte';

/** The keyed domain layout remounts the page when the domain changes. */
export function useToolPage(
    lookup: (force: boolean) => Promise<unknown>,
    tool: 'dns' | 'email' | 'rdap' | 'propagation'
) {
    const domain = getDomain();
    onMount(() => { if (domain.isValid) void lookup(false); });

    async function handleRefresh() {
        domain.resetToolState(tool);
        await lookup(true);
    }

    return { handleRefresh };
}
