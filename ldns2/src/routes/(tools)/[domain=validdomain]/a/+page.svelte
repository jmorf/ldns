<script lang="ts">
  import RecordTypePage from '#lib/components/RecordTypePage.svelte';
  import { A_PAGE } from '#lib/utils/seoContent.ts';
  import { generateARecordFaqJsonLd } from '#lib/utils/faqJsonLd.ts';
</script>

<RecordTypePage config={A_PAGE} faq={generateARecordFaqJsonLd} />
