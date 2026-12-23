# Toggle

`src/components/ui/toggle/`. One chip that is on or off: a pill on a raised surface that fills with `--ink` when
it's on. Screen readers hear it as a pressed or unpressed button (`aria-pressed`).

## When to use it

- A filter a student can switch on and off on its own, next to others that work the same way: the question bank's
  units, months and question types, the mock's topics, a paper page's "Types".
- A row where several can be on at once. If only one can be chosen, use [Toggle Group](toggle-group.md).
- Not for a setting with a sliding switch (Reduce motion, Reading guide): those are `role="switch"` rows in
  settings and will be `switch`.

## Independent controls in New Design phone simulations

Shared Toggle gets this treatment automatically in a New Design phone simulation. Use `data-sim-toggle`
with `aria-pressed` on an existing native button whose established size/style must stay intact. Pass
`phoneLab={false}` if a Toggle needs another semantic treatment; built-in family and feedback classes retain
their colors. A generic independent toggle is neutral when off,
and uses `--accent` with `--accent-ink` when on. Native checkboxes keep their checkbox semantics and
use the theme's accent. These visual rules apply only to New Design phone simulations.

This is not a selector for every pressed button. Do not opt in a mutually exclusive Seg, a launcher,
a momentary action such as Play/Pause, or semantic feedback such as chemistry family and correct/wrong
states. Option selection is separate. Classic, wider layouts and unmarked controls keep their styling.

## Using it

```svelte
<script lang="ts">
  import { Toggle } from '../ui/toggle';
</script>

<Toggle pressed={fMonths.includes(m)} onclick={() => (fMonths = toggle(fMonths, m))}>{name}</Toggle>
<Toggle pressed={on} onPressedChange={(next) => (on = next)}>Show mark scheme <small>12</small></Toggle>
```

It is controlled: it shows `pressed` and never flips itself. Change your own state in `onPressedChange(next)` or
`onclick`, so a chip that stays on when pressed again ("All") can't drift out of step.

| Prop | What it does |
|---|---|
| `pressed` | On or off. |
| `onPressedChange` | Called with the state it should change to. Skipped if your `onclick` calls `e.preventDefault()`. |
| `class` | A family colour for the on state (`t-redox`, `t-ligand`, `t-acidbase`, `t-amph`, `t-cond`, `t-accent`), or a feature's layout class. |
| `bind:ref` | The element itself. |
| anything else | `title`, `disabled`, `aria-*`, `data-*` pass straight through. |

In an Astro page whose script reads the chips (`TypeFilter.astro`), write the button and take its class from
`toggleClass()`. Never write `class="fchip"` by hand: the build fails on a new one. The labs still do, and move
over when they are open for changes again.

## How it looks

- `--raised` with an inner highlight and a `--rim` hairline that turns `--accent` on hover; on: `--ink` fill,
  `--bg` text. A count after the words goes in `<small>`.
- Taller on a phone or tablet (38px), set once in `app-shell.css`.
