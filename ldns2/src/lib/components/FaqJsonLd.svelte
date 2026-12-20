<script lang="ts">
    import type { FaqPage } from "#lib/utils/faqJsonLd.ts";
    import { jsonLdScript } from "#lib/utils/jsonLdScript.ts";

    interface Props {
        faqData: FaqPage | null;
    }

    let { faqData }: Props = $props();
</script>

<svelte:head>
    {#if faqData}
        {@html jsonLdScript(faqData)}
    {/if}
</svelte:head>