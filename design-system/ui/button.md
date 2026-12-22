# Button

`src/components/ui/button/`. The site's one button: a pill with a hairline rim, bold 13px text, and an icon before the
words when it helps. With `href` it is a link that looks like a button, for going to another page.

## When to use it

- Any action a student presses: Mark, Check with Kernel, Save a copy, Start the mock.
- A link that is a main way on from a page ("Mock paper", "Practice by topic"): `<Button href=…>`.
- Not for an on/off switch in a row of them (a filter chip, a tool in the pen pad), or for tabs. Those will be
  `toggle`, `toggle-group` and `tabs`.
- Not for an icon-only button in a toolbar (Kernel's header, the pen pad). Those keep their own compact look for now
  and will become `size="icon"` when they move over.

## Using it

```svelte
<script lang="ts">
  import { Button } from '../ui/button';
</script>

<Button variant="primary" size="lg" onclick={markAll}>Mark whole paper</Button>
<Button onclick={clear}>Clear my answers</Button>
<Button href={`/papers/${s.id}/topics/`}>Practice by topic</Button>
<Button variant="danger" onclick={deleteAll}>Delete all chats</Button>
```

In an Astro page: `import Button from '…/components/ui/button/Button.astro'`, used the same way, with a `<slot>` for
the words.

Where a component can't be used, take the classes from `buttonClass()`:

```ts
import { buttonClass } from '../ui/button';
<Popover.Trigger class={buttonClass({ class: 'px-trigger' })}>…</Popover.Trigger>   // another primitive's trigger
b.className = buttonClass({ size: 'sm' });                                           // plain TS (handoff.ts, cropZoom.ts)
```

| Prop | What it does |
|---|---|
| `variant` | `default` (the quiet bordered pill), `primary` (the accent: the one main action in a place, at most one per group), `danger` (in `--bad`: deletes or clears for good) |
| `size` | `sm` (tight rows, Kernel's cards), `md` (the default), `lg` (the control height, for a page's main call to action) |
| `href` | Makes it a link. Leave it out for a `<button type="button">`; pass `type="submit"` inside a form. |
| `class` | A feature's own class, for its place in a layout (width, margin, `flex`). Never its colours or shape. |
| `bind:ref` | The element itself. |
| anything else | `onclick`, `disabled`, `title`, `aria-*`, `data-*`, `target`… pass straight through. |

Never write `class="btn …"` by hand: the build (`scripts/ui-check.mjs`) fails on a new one. The labs still do, and
move over when they are open for changes again.

## How it looks

- **Classic:** `--raised` with an inner highlight and a `--rim` hairline; the rim turns `--accent` on hover. Primary is
  `--accent` with `--accent-ink` text and a soft glow under it.
- **Redesign (`/next/`):** flat: `--card` with a `--hair` line, a darker card on hover, and a press that sinks
  (`scale(.97)`). Primary's arrow icon nudges right on hover.
- Disabled is at 45% and doesn't react. Forced colours (Windows high contrast) draw it in system colours, primary
  highlighted.
- Sizes come from `--ctl` on large buttons, so a phone or tablet makes them taller by itself. A place that needs a
  bigger tap target on a phone sets `min-height` beside its own layout, never on every button.
