<script lang="ts">
  /* One row: a title, a line under it, and anything after (a tag, a switch). `index` is its place in the list, which
     the keys count by. `onSelect` runs on a click or on Enter while it's active (Ctrl or ⌘ held: e.ctrlKey/metaKey). */
  import type { Snippet } from 'svelte';
  import { useCommand, type Choose } from './context.svelte';

  let { index, onSelect, class: cls = '', children }: {
    index: number;
    onSelect: Choose;
    /** `big` for a row that is an answer; a feature's own class */
    class?: string;
    children: Snippet;
  } = $props();
  const ctx = useCommand('Item');
  $effect(() => ctx.add(index, (e) => onSelect(e)));
  const on = $derived(ctx.active === index);
</script>

<button type="button" id={ctx.itemId(index)} class="cmd-row {cls}" class:cmd-at={on} role="option" aria-selected={on} tabindex="-1"
  onpointermove={() => ctx.move(index)} onclick={(e) => onSelect(e)}>{@render children()}</button>
