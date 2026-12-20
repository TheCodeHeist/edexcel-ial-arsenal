<script lang="ts">
  /* The dialog's heading. It names the dialog for screen readers (Content points aria-labelledby at it).
     eyebrow is the small mono line above it ("Stored locally · Zero accounts"). */
  import type { Snippet } from 'svelte';
  import { useDialog } from './context.svelte';

  let { eyebrow, class: cls = '', children }: { eyebrow?: string; class?: string; children: Snippet } = $props();
  const ctx = useDialog('Title');
  $effect(() => { ctx.hasTitle = true; return () => { ctx.hasTitle = false; }; });
</script>

<div class="ui-dialog-heading {cls}">
  {#if eyebrow}<span class="eyebrow">{eyebrow}</span>{/if}
  <h2 id={ctx.titleId} class="ui-dialog-title">{@render children()}</h2>
</div>
