<script lang="ts" generics="K extends string">
  /* SortHead: a column heading that sorts the table (design-system/ui/table.md). The feature keeps its own sort
     functions, because "most often set" or "longest since" mean something only it knows; this only says which
     column is chosen and which way round, and tells screen readers with aria-sort.

     The first press on a column sorts it its natural way (`order`: A to Z for names, biggest first for counts).
     Pressing the chosen column again turns it round (`flip`), and the feature reverses its rows. */
  import type { Snippet } from 'svelte';

  let { key, sort = $bindable(), flip = $bindable(false), order = 'descending', class: cls = '', children }: {
    /** this column's sort */
    key: K;
    /** the column the table is sorted by */
    sort: K;
    /** the chosen column is the other way round from its natural order */
    flip?: boolean;
    /** which way this column sorts on the first press */
    order?: 'ascending' | 'descending';
    class?: string;
    children: Snippet;
  } = $props();

  const on = $derived(sort === key);
  const now = $derived(on ? (flip ? (order === 'ascending' ? 'descending' : 'ascending') : order) : undefined);
  function press() {
    if (on) flip = !flip;
    else { sort = key; flip = false; }
  }
</script>

<th scope="col" class={cls} aria-sort={now ?? 'none'}>
  <button type="button" class="ui-sort" onclick={press}>
    {@render children()}
    <svg viewBox="0 0 24 24" aria-hidden="true" data-dir={now}><path class="up" d="M8 10l4-4 4 4" /><path class="down" d="M8 14l4 4 4-4" /></svg>
  </button>
</th>
