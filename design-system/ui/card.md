# Card

`src/components/ui/card/`. A box that holds one thing: a question, a settings group, a resource, a choice. There are
two, and which one is never a matter of taste:

- **surface** (default): the page's card, `.panel`. Liquid Glass on Classic, a flat card with a hairline on the
  redesign (`base.css`, `flat.css`; the same surface as the search box and the tabs). It sits on the page.
- **inset**: a card *inside* a surface, a dialog or a popover (Kernel's settings groups, the resources, the
  contribution choices, the layout prompt's two layouts). Solid, never glass on glass, with a hairline (`--rim`, or
  `--hair` on the redesign), `--r-md` corners and 14px padding (12px on a phone).

As a link or a button the whole card is the target: an inset card's rim turns accent on hover.

## Using it

```svelte
<script lang="ts">
  import { Card } from '../ui/card';
</script>

<Card as="section" variant="inset" class="kx-card">…</Card>
<Card as="li" variant="inset" class="res-card">…</Card>
<Card variant="inset" href={url}>…</Card>
<Card variant="inset" onclick={choose}>…</Card>
```

`Card.astro` takes the same props (no `onclick`).

Where the element has to stay in its own file, because that file's scoped styles or `class:`/`use:` directives are on
it, take the class from `cardClass()`: `<li class={cardClass({ class: 'qcard' })} class:on={…}>`, or
`cardClass({ variant: 'inset', link: true, class: 'lp-card' })` on a `<button>`. Most of the site's page cards do this.

| Prop | What it does |
|---|---|
| `variant` | `surface` (default) or `inset` |
| `as` | The element: `div` (default), `li` in a list, `section` with a heading, `article`, `aside`, `header` |
| `href` | The whole card is a link |
| `onclick` | The whole card is a button (one choice of a few) |
| `class` | The feature's class, for layout inside the card (its own gap, grid, widths) |

## Rules

- A card holds one thing. Don't put a surface card inside a surface card: the inner one is `inset`.
- A feature's CSS may lay out what's inside a card, but never redraw the card (border, background, radius, shadow).
- Never write `class="panel"` or `class="glass"` by hand: the build fails on a new one. The labs still do, and look
  the same until they move over. The booklet's docked window keeps `glass` as a window, not a card.
- The question card (`.qcard`) is a surface card today; it becomes its own block, `question-card`.
