<script lang="ts">
  /* A small heading over a group of items. Not focusable. */
  import type { Snippet } from 'svelte';
  let { children }: { children: Snippet } = $props();
</script>

<div class="ui-menu-label" role="presentation">{@render children()}</div>
