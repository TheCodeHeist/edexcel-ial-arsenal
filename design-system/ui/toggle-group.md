# Toggle Group

`src/components/ui/toggle-group/`. Pick one of a few. Two looks:

- **seg** (the default): the segmented control. A track with one pill that slides to the chosen item. Layout,
  Appearance, Text size, Per page, Whole questions / Matching parts.
- **chips**: a small label, then a row of [Toggle](toggle.md) chips, one of them on. The d-block lab's "Filter by
  family".

Screen readers hear a labelled group of pressed/unpressed buttons. ArrowLeft and ArrowRight move between the items,
Home and End to the ends.

## When to use it

- Two to six choices, exactly one chosen, each a word or two, and the choice shows its effect straight away.
- Not for views of one thing that swap the content under them (Topics, Heatmap, Repeats): that's [Tabs](tabs.md).
- Not when several can be on at once: use Toggles in a row.
- Many choices, or long ones: a select.

## Using it

```svelte
<script lang="ts">
  import * as ToggleGroup from '../ui/toggle-group';
</script>

<!-- options: [value, label, short label for narrow screens?] -->
<ToggleGroup.Root label="Per page" bind:value={perPage} options={[['10', '10'], ['20', '20'], ['50', '50']]} />

<!-- an item that holds more than words -->
<ToggleGroup.Root label="AI provider" value={s.provider} onValueChange={choose}>
  <ToggleGroup.Item value="puter">Puter account</ToggleGroup.Item>
  <ToggleGroup.Item value="other">Other key <small>beta</small></ToggleGroup.Item>
</ToggleGroup.Root>

<ToggleGroup.Root look="chips" label="Family" bind:value={fam}>
  <ToggleGroup.Item value="redox" class="t-redox">Redox</ToggleGroup.Item>
</ToggleGroup.Root>
```

| Root prop | What it does |
|---|---|
| `value` | The chosen value. `bind:value`, or pass it and change it in `onValueChange`. |
| `onValueChange(v, e)` | After a different item is chosen, with the click (a theme change starts its animation from it). Choosing the chosen one again does nothing. |
| `label` | What the group chooses, for screen readers. The chips look also shows it. |
| `look` | `seg` or `chips`. |
| `density` | `lab-compact` for compact New Design phone lab segments; leave unset in other controls. |
| `slide` | seg look: the pill slides (default). `false` for a row that wraps or scrolls sideways (the booklet's sections, the maths tables), where a sliding pill would jump between lines. |
| `heading` | chips look: show `label` before the chips (default) or not. |
| `options` | Items from data, instead of `<ToggleGroup.Item>`s. |
| `class` | A feature's class for its place (`pp-seg` in settings, `kx-seg` in Kernel). |

An Item takes `value`, `class`, `label` (the screen-reader name when the words are short or an icon), `title`,
`disabled` and `onclick`. Calling `e.preventDefault()` in its `onclick` keeps the choice where it is, for a choice
that can be cancelled: switching the site's layout asks first, so the pill moves only once the layout does.

Never write `class="seg"` or `class="frow"` by hand, or import the old `Seg.svelte` / `FilterRow.svelte`: the build
fails on new ones. Those two stay only for the labs, and pass straight through to this. `SideTabs` (the booklet's
docked side window) keeps its own slide logic for now.

## How it looks

- seg: a pill track; the chosen item is a filled `--ink` pill with `--bg` text, the others `--muted`. The pill slides
  with the site's spring, or jumps when motion is reduced. Flat (redesign): no inner highlight on the pill.
- On narrow screens an item with a short label shows that instead.
- In New Design phone simulations, `density="lab-compact"` uses the original compact track and monospaced
  labels so equally long short choices (e.g. Ni and Fe) have equal widths. The visual track stays compact while
  the actual touch area is at least 44px in either direction, with the vertical extension reserved outside the
  track and between wrapped rows. The indicator slides within a row, but switches directly between rows.
  The legacy lab-only `Seg` wrapper opts in automatically. A reader's
  dyslexia-friendly typeface or text size still takes precedence. This does not change the default phone Toggle Group (e.g. the Home subject selector), Classic, tablet, desktop, or independent toggles.
- chips: the label in small mono capitals, 64px wide, on its own line under 760px.
