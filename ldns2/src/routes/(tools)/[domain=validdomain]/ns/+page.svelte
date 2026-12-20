<script lang="ts">
  import RecordTypePage from '#lib/components/RecordTypePage.svelte';
  import { NS_PAGE } from '#lib/utils/seoContent.ts';
  import { generateNsFaqJsonLd } from '#lib/utils/faqJsonLd.ts';
</script>

<RecordTypePage config={NS_PAGE} faq={generateNsFaqJsonLd} />
