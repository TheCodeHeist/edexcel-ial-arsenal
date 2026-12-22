<script lang="ts">
  /* The spec points a part tests, as chips that open each point's topic page under `base`. */
  import Badge from '../../ui/badge/Badge.svelte';
  import type { TopicLike } from './crop';

  let { topics, base }: { topics: TopicLike[]; base: string } = $props();
</script>

{#if topics.length}
  <div class="topics">
    {#each topics as t (t.id)}<Badge href={`${base}/${encodeURIComponent(t.id)}/`} title={t.text}>{t.short}</Badge>{/each}
  </div>
{/if}
