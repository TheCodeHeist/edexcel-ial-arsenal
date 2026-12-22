# Input Group

`src/components/ui/input-group/`. A field with things inside it: an icon, a bit of text, small buttons. The group
*is* the field: the same pill as [Input](input.md) (`fieldClass()`, so the same sizes, rim, 16px on touch screens),
laid out as a row, and its rim and focus ring follow the input inside. Addons are muted; a button inside is a small
round one that sits in the pill's end.

## The search box

The site's search box is `SearchField`, an Input Group with a magnifier:

```svelte
<script lang="ts">
  import { SearchField } from '../ui/input-group';
</script>

<SearchField bind:value={q} bind:ref={searchEl} label="Find a topic across all units" placeholder="Find a topic, code or keyword…" />
<SearchField size="sm" bind:value={q} label="Filter spec points" placeholder="Filter spec points…" oninput={reset} />
```

| Prop | What it does |
|---|---|
| `label` | Its name for screen readers (the placeholder shows an example; it isn't a label) |
| `size` | `lg` (default) for a page's main search; `sm` inside a panel or window |
| `oninput` | Called with the new text on every keystroke |
| `after` | A snippet at the end (a count, a clear button) |
| `class` | The feature's class for width and place |
| `bind:value`, `bind:ref` | The text, and the input element |

Anything else (`data-autofocus`, `enterkeyhint` …) goes to the input.

## Building one

```svelte
<script lang="ts">
  import * as InputGroup from '../ui/input-group';
</script>

<InputGroup.Root size="sm" mono class="score-wrap">
  <InputGroup.Addon><InputGroup.Button aria-label="Subtract 1 mark" onclick={down}>−</InputGroup.Button></InputGroup.Addon>
  <InputGroup.Input type="number" inputmode="numeric" min="0" max={max} value={got} aria-label="Marks for question 3" />
  <InputGroup.Addon>/ {max}</InputGroup.Addon>
  <InputGroup.Addon><InputGroup.Button aria-label="Add 1 mark" onclick={up}>+</InputGroup.Button></InputGroup.Addon>
</InputGroup.Root>
```

- `Root`: `as="label"` when a click anywhere should focus the input (a search box); a `div` (default) when it holds
  buttons. `size` and `mono` as on Input.
- `Addon`: an icon (with `aria-hidden`), a unit or a total. It shows where it sits in the markup, before or after.
- `Input`: the bare input. Every `<input>` attribute; `aria-invalid` turns the whole group's rim `--bad`.
- `Button`: a small round button inside (−, +, clear, show). Give it an `aria-label` when it shows only a symbol.

## Rules

- One input per group. Two fields side by side are two fields.
- The input needs a name: `label` on SearchField, `aria-label` or a `<label>` otherwise.
- Never hand-build a search pill (`class="search"`) or use the old `SearchInput`: the build fails on a new one. The labs
  still use `SearchInput` and keep their glass search until they move over.
