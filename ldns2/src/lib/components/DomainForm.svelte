<script lang="ts">
    import { Search } from "lucide-svelte";
    import { goto } from "$app/navigation";
    import { extractDomainFromUrl, isValidDomain } from "@ldns/core/domain-parser";

    interface Props {
        targetPath?: string;
    }

    let { targetPath = '' }: Props = $props();

    let domain = $state("");

    const hostname = $derived(extractDomainFromUrl(domain.trim()));
    const valid = $derived(isValidDomain(hostname));

    function handleSubmit(e: SubmitEvent) {
        e.preventDefault();
        if (valid) void goto(`/${hostname}${targetPath}`);
    }
</script>

<div class="w-full max-w-xl mx-auto">
    <form
        class={`flex rounded-lg focus-within:ring-2 ${
            valid
                ? "ring-2 ring-ok-500 focus-within:ring-ok-500"
                : "ring-0 focus-within:ring-primary-500"
        }`}
        onsubmit={handleSubmit}
    >
        <input
            type="search"
            bind:value={domain}
            placeholder="Example.com, domain.net, name.org…"
            title="Enter a domain name to query"
            required
            class={`flex-1 py-4 px-6 text-lg rounded-s-lg bg-surface-2 border border-line-strong text-fg placeholder-fg-subtle focus:outline-none focus:ring-0 ${
                valid
                    ? "border-ok-500/30 focus:border-ok-500/30"
                    : "focus:border-line-strong"
            }`}
        />
        <button
            class={`rounded-e-lg py-4 px-6 bg-primary-600 hover:bg-primary-700 text-fg transition-colors border-l-0 ${
                valid ? "border-ok-500/30" : ""
            }`}
            type="submit"
        >
            <Search class="h-6 w-6" />
        </button>
    </form>
</div>
