# Dialog

`src/components/ui/dialog/`. A window in the middle of the screen. The page behind it is dimmed and can't be used
until it closes. On a phone it comes up from the bottom as a sheet (the same sheet as a [Drawer](drawer.md)).

## When to use it

- A task or a piece of information that interrupts the page: progress and backup, keyboard shortcuts, a guide.
- Not for a question that needs a yes or no answer before something is lost: that is `alert-dialog` (planned).
- Not for something that should stay open while the student keeps working on the page: that is a `sheet`
  (over the page, from the side) or a `sidebar` (docked beside it).
- Not for a short list of choices hanging off a button: that is `popover` or `dropdown-menu`.

## Anatomy

```svelte
<script lang="ts">
  import * as Dialog from '../ui/dialog';
  let open = $state(false);
</script>

<Dialog.Root bind:open>
  <Dialog.Trigger class="btn">Show progress</Dialog.Trigger>
  <Dialog.Content size="md">
    <Dialog.Header eyebrow="Stored locally" title="Revision Progress" />
    <Dialog.Body>…what scrolls…</Dialog.Body>
    <Dialog.Footer>…buttons…</Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
```

| Part | What it is |
|---|---|
| `Root` | Holds `open` (bindable) and calls `onOpenChange`. Renders nothing itself. |
| `Trigger` | A button that opens it. Optional: you can set `open` from anywhere instead. |
| `Content` | The `<dialog>` and its window. Owns opening, closing, focus, Escape, scroll locking and the phone sheet. |
| `Header` | The top row: title on the left, Close on the right. `title`/`eyebrow` for the short form, or children. `actions` adds buttons before Close. `close={false}` leaves Close out. |
| `Title`, `Description` | Name and describe the dialog to screen readers (wired up with `aria-labelledby`/`aria-describedby`). |
| `Body` | The part that scrolls. Header and Footer stay put. |
| `Footer` | A row of actions under a line. Main action on the right. |
| `Close` | A ✕ button (hidden on a phone sheet, kept for screen readers), or wrap your own words in it for a desktop footer: `<Dialog.Close>Cancel</Dialog.Close>`. Don't put a Done button in a sheet. |

## Content props

| Prop | Default | Meaning |
|---|---|---|
| `size` | `md` | Width: `sm` 540px, `md` 680px, `lg` 860px (never wider than the screen). |
| `align` | `top` | `top` sits it near the top of the screen, like the site's other windows. `center` centres it. |
| `label` | | A name for screen readers when there is no `Title`. |
| `dismissible` | `true` | `false`: Escape, the backdrop and swiping don't close it. Only its own buttons do. |
| `onEscape` | | Called on Escape. Return `true` to keep it open (the search palette clears its box first, then closes on the next Escape). |
| `snapPoints`, `snap` | | Phone sheet only: see [Drawer](drawer.md#snap-points). Leave them out: every sheet opens all the way up on a phone (half-way on a tablet) and drags between the two. |
| `behind` | | A snippet of decoration over the dimmed page and behind the window, such as the New Year fireworks. It can't be clicked and isn't read out, and it is gone when the dialog closes. It must keep still for reduced motion. |
| `class` | | Added to the window, for layout tweaks only (a max height, a grid). |

## Look

- Window: the `--overlay-*` surface, `--r-xl` corners (squircle where supported), and the `popin` arrival.
- Header: 14px/16px padding, a hairline (`--line`) under it, title in the display face at 20px, eyebrow above it.
- Body: 12px/16px padding, scrolls on its own, and doesn't hand its scroll to the page.
- Footer: 12px/16px padding, a hairline above it, space-between.
- Backdrop: `--scrim`. In the redesign that is a veil of the page's own colour.

## Behaviour

- Opens with `showModal()`, so it is in the top layer: no z-index, and the page behind is inert.
- Focus goes to the first thing that asks for it (`data-autofocus`), else the first control (usually Close), and back to
  whatever had it before when the dialog closes. As a phone sheet it focuses the sheet itself, so no keyboard pops
  up on its own.
- On a phone it is a sheet with no visible close button: a tap outside, a drag down or Escape closes it (see
  [Drawer](drawer.md#no-close-button)).
- Escape is caught as a key press, not through the `<dialog>`'s `cancel` event: Chrome stops sending `cancel` after
  one has been stopped, until the page sees another click or key, which would break an Escape that goes back a
  step. `cancel` (Android's back gesture) just closes it.
- Escape, a click on the backdrop (a press that starts and ends there, so a text selection dragged out of the
  window doesn't close it) and Close all set `open` to `false`.
- The page doesn't scroll behind it (`html.ui-locked`; several open at once are counted).
- Closing fades and shrinks it slightly (140ms) before it goes.

## Don't

- Don't write `role="dialog"`, a backdrop, an Escape listener or `focusTrap` in a feature. `pnpm run build`
  (`scripts/ui-check.mjs`) fails if you do.
- Don't restyle `.ui-dialog-*` from a feature. Add a prop to the component instead.

### In-place modal layer

Use `Dialog.Layer` only when an existing page surface must stay mounted and
morph in place, and putting a fresh surface inside `Dialog.Content` would
replace its controls. Give it `open`, `label`, `onDismiss` and the persistent
children. Optional `initialFocus` and `returnFocus` designate the actual focus
targets. Set `exiting` while the consumer's visual collapse runs: native modal
interaction and scroll locking release at dismissal, and the inert exit is
removed when the collapse finishes. A launcher inside that same surface
regains focus when it is interactive again, unless the user has already moved
focus elsewhere. It uses the shared native Dialog scrim
and stacking, not a page-level backdrop or focus trap. The surface owns its
own layout and gesture geometry; for ordinary swipe-to-close sheets, use
`Drawer.Content` instead.

The generic lifecycle fixture is independent of any site feature: start
`pnpm dev --port 4328` and run
`ARSENAL_URL=http://127.0.0.1:4328 node scripts/test-dialog-layer.mjs`
with Playwright installed (or set `PLAYWRIGHT_MODULE` and
`CHROMIUM_EXECUTABLE` to your test environment). It exercises real native
focus, nested scroll locking, backdrop interaction, persistent state and
unmount/reopen on phone and desktop.
