<script lang="ts">
  /* The part of the dialog that scrolls when there's too much to fit. The header and footer stay put. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  let { class: cls = '', children, ...rest }: HTMLAttributes<HTMLDivElement> & { class?: string; children: Snippet } = $props();
</script>

<div class="ui-dialog-body {cls}" {...rest}>{@render children()}</div>
