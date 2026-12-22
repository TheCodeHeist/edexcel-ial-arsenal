<script lang="ts">
  /* What the list says when there are no rows: "No matches", or that it's still getting ready. */
  import type { Snippet } from 'svelte';
  let { children }: { children: Snippet } = $props();
</script>

<p class="cmd-empty">{@render children()}</p>
