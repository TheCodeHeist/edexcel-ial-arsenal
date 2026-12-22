# Table

`src/components/ui/table/`. One look for the site's data tables, and `SortHead` for a column a student can sort by.
A table is still a plain `<table>` (with `scope` on its headings), so screen readers, copy-paste and printing work
as they should.

## When to use it

- Rows of facts with the same columns: spec points with how often they're set, the query language's fields.
- Not for a grid of links laid out in rows (the paper browser, the series grid on a subject's papers page). Those are
  navigation and keep their own look.
- Not for maths or statistics tables that copy a printed layout (the formula book's tables, `ui/MathsTables`).
- The labs' result tables (`.rtab`) should move onto it too. That waits until the labs are open for changes again.

## Using it

```svelte
<script>
  import { SortHead } from '../ui/table';
  let sort = $state('spec');
  let flip = $state(false);
  const rows = $derived.by(() => {
    const xs = sortBy(sort);                 // the feature's own sort: only it knows what "most often" means
    return flip ? [...xs].reverse() : xs;
  });
</script>

<div class="ui-table-wrap">
  <table class="ui-table">
    <thead><tr>
      <SortHead key="spec" order="ascending" bind:sort bind:flip>Spec point</SortHead>
      <SortHead key="marks" class="num" bind:sort bind:flip>Marks / paper</SortHead>
      <th scope="col">Last set</th>
    </tr></thead>
    <tbody>…<tr><th scope="row">…</th><td class="num">…</td></tr>…</tbody>
  </table>
</div>
```

| Class or prop | What it does |
|---|---|
| `.ui-table` | The look: hairline rows, mono uppercase headings, row headings in bold. |
| `.ui-table.compact` | Tighter rows, for a reference table inside a panel. |
| `.num` | On a cell or heading: right-aligned, tabular figures. |
| `.ui-table-empty` | The one cell of a "Nothing here" row. |
| `.ui-table-wrap` | Scrolls a wide table sideways on a phone instead of widening the page. |
| `SortHead` `key`, `bind:sort` | The column's sort, and the table's chosen one. |
| `SortHead` `bind:flip` | Set when the chosen column is pressed again. The feature reverses its rows. |
| `SortHead` `order` | Which way the column runs on the first press: `ascending` for names, `descending` (the default) for counts, so "most" comes first. |

## How it looks and behaves

- Each sortable heading is a button holding the label and a small up/down arrow pair. The chosen column's label is
  in `--ink` and its one arrow, pointing the way it runs, is in `--accent`. The others' arrows are faint.
- The `<th>` carries `aria-sort` (`ascending`, `descending` or `none`), so a screen reader says how the table is sorted.
- Pressing a new column sorts it its natural way. Pressing the chosen one again turns it round.
