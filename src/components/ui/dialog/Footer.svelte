<script lang="ts">
  /* The bottom row for the dialog's actions (Export, Save, Cancel). It never scrolls away. */
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  let { class: cls = '', children, ...rest }: HTMLAttributes<HTMLElement> & { class?: string; children: Snippet } = $props();
</script>

<footer class="ui-dialog-footer {cls}" {...rest}>{@render children()}</footer>
