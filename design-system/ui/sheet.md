# Sheet

`src/components/ui/sheet/`. A [Dialog](dialog.md) that comes in from the side of a wide screen, full height, for a
panel of settings or details that belongs beside the page. On a phone it is a bottom sheet, like every dialog, so
the [sheet rules](drawer.md) apply there.

```svelte
<script lang="ts">import * as Sheet from '../ui/sheet';</script>
<Sheet.Root bind:open>
  <Sheet.Content side="right" label="Filters">
    <Sheet.Header title="Filters" />
    <Sheet.Body>…</Sheet.Body>
  </Sheet.Content>
</Sheet.Root>
```

Every part except Content is Dialog's. Width is 420px (`--ui-sheet-w`). Nothing uses it yet: it exists so a side
panel over the page is never built inside a feature.
