# Tabs

`src/components/ui/tabs/`. Views of one thing, one shown at a time: words in a row over a hairline, the chosen one
underlined in `--accent`, a count after a label in small mono. Insights' Topics, Heatmap, Repeats, Paper make-up.

Screen readers hear a tab list. Only the chosen tab is in the Tab order. ArrowLeft and ArrowRight move to the next
tab and open it, and Home and End go to the ends.

## When to use it

- The content under the row changes completely between choices, and the choice can be linked to (Insights keeps it
  in the address).
- Not for a setting or a filter (that's [Toggle Group](toggle-group.md)), or for going to another page (the subject
  tabs in the top bar are links).

## Using it

```svelte
<script lang="ts">
  import * as Tabs from '../ui/tabs';
</script>

<Tabs.Root bind:value={view} onValueChange={setView}>
  <Tabs.List label="Views" options={[['topics', 'Topics', tested.length], ['heatmap', 'Heatmap']]} />
  <Tabs.Content value="topics">…</Tabs.Content>
  <Tabs.Content value="heatmap">…</Tabs.Content>
</Tabs.Root>
```

- `Tabs.Root`: `value` (bind it), `onValueChange(v)`. Holds the state only; draws nothing.
- `Tabs.List`: `label` for screen readers, and `options` (`[value, label, count?]`) or `<Tabs.Trigger value>`s.
- `Tabs.Content`: optional. It draws the `role="tabpanel"` and links it to its tab. A feature that already shows its
  views with `{#if}` can leave it out (both Insights pages do for now).

Never write `role="tablist"` or `class="subtabs"` by hand, or import the old `SubTabs.svelte`: the build fails on
new ones. `SubTabs` stays only for the labs and passes straight through to this.

## How it looks

- Bold words in `--muted`; the chosen one in `--ink` with a 2.5px `--accent` underline that slides between tabs.
- The row has a `--line` hairline under it and 16px below.
