<script lang="ts">
  /* The rows. Pressing one leaves the focus in the box, so the keys still work after a click. */
  import type { Snippet } from 'svelte';
  import { useCommand } from './context.svelte';

  let { label, class: cls = '', ref = $bindable(), children }: {
    /** what the rows are, for screen readers ("Results") */
    label: string;
    class?: string;
    ref?: HTMLElement;
    children: Snippet;
  } = $props();
  const ctx = useCommand('List');
  const hold = (e: MouseEvent) => { if ((e.target as Element).closest('button')) e.preventDefault(); };
</script>

<div bind:this={ref} class="cmd-list {cls}" data-sheet-scroll id={ctx.listId} role="listbox" tabindex="-1" aria-label={label} onmousedown={hold}>
  {@render children()}
</div>
