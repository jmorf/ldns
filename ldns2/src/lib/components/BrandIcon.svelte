<script lang="ts">
  import { siFirefoxbrowser, siGithub, siGooglechrome } from 'simple-icons';

  const icons = { chrome: siGooglechrome, firefox: siFirefoxbrowser, github: siGithub };
  let { name, size }: { name: keyof typeof icons; size: number } = $props();
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
  <path d={icons[name].path} />
</svg>
