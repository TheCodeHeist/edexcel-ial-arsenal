# Command

`src/components/ui/command/`. A box to type in, over a list of rows, worked from the keyboard. It's the control
centre's search (Ctrl+K), inside a Dialog.

- ↑ and ↓ move the active row, round from the end to the start. Enter runs it (Ctrl or ⌘ held: "in a new tab", if
  the feature supports it). Hovering a row makes it active; clicking runs it.
- The focus stays in the box the whole time, even after a click on a row. Screen readers hear a combobox and follow
  the active row through `aria-activedescendant`.
- It doesn't match rows to what's typed. The feature works out the rows and draws the ones it wants (the control
  centre asks `lib/control`), so the matching can be as clever as it needs.

## Using it

```svelte
<script lang="ts">
  import * as Command from '../ui/command';
  let q = $state(''), sel = $state(0);
</script>

<Command.Root bind:active={sel}>
  <Command.Input bind:value={q} label="Search, or type what you want to do" placeholder="Search…" />
  <Command.List label="Results">
    {#each rows as r, i (r.id)}
      {#if r.group !== rows[i - 1]?.group}<Command.Group heading={r.group} />{/if}
      <Command.Item index={i} onSelect={(e) => run(r, e.ctrlKey || e.metaKey)}>
        <span class="cmd-txt"><b>{r.title}</b><small>{r.sub}</small></span>
      </Command.Item>
    {:else}
      <Command.Empty>No matches for “{q}”.</Command.Empty>
    {/each}
  </Command.List>
</Command.Root>
```

- `Command.Root`: `bind:active` (the active row's index) and `onActiveChange(i)`. Holds the state and draws
  nothing.
- `Command.Input`: the box, with a magnifier before it. `bind:value`, `bind:ref`, `label`, an `after` snippet for the
  end of the line (a clear button, a key hint), and anything an `<input>` takes. Your own `onkeydown` runs first;
  call `e.preventDefault()` in it to keep a key from the Command (the control centre adds → for a row's other
  actions and ← to come back).
- `Command.List`: `label`, `bind:ref`.
- `Command.Item`: `index` (its place, which the keys count by), `onSelect(e)`, and `class` (`big` for a row that is
  an answer, `danger` for one waiting for a second press).
- `Command.Group`: a small heading over the rows that follow. `Command.Empty`: what the list says with no rows.

Never write `role="combobox"` or `role="listbox"` by hand: the build fails on a new one.

## How it looks

- The box sits on its own line over a `--line` hairline, the text 15px (16px on a phone, so iOS doesn't zoom).
- A row is a title in 14px `--ink` with a line under it in 12px `--muted`; the active row is tinted `--accent-soft`
  with a faint accent rim. Rows are taller on a phone (54px).
- Group headings in small `--muted` type.
