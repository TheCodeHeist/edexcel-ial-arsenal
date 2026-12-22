# Empty

`src/components/ui/empty/`. What a place says when it has nothing to show. Say what is missing and what to do next.

```svelte
<script lang="ts">import { Empty, emptyClass } from '../ui/empty';</script>
<Empty title="Couldn't load WPH11"><p>Check your connection and pick the unit again.</p></Empty>
<Empty variant="line">No matching constants.</Empty>
<div class={emptyClass({ class: 'res-empty-unit' })}>…</div>   <!-- keeps its own markup -->
```

- `card` (default): a surface card drawn quieter: centred, muted, dashed in the redesign, with an optional heading.
  This is also the `empty-state` block: every "nothing here yet" view (unit pages, the bank, mocks, Insights,
  resources, the hubs) uses it.
- `line`: one muted sentence inside a list or panel (Kernel's chat list, the booklet, Insights, a topic's resources).

`empty-state`, `kx-empty`, `if-empty`, `db-empty` and `res-empty` written by hand fail the build.
