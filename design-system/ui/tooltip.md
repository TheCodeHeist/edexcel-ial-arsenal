# Tooltip

`src/components/ui/tooltip/`. The name of a control, or a short hint about it, shown beside it. Every `title` on
the site shows as this tooltip: on hover, on keyboard focus, and on a long press on a touch screen. Before this, the
browser's own title tooltips never showed on phones or tablets at all, and couldn't be reached from the keyboard.

## Using it

Write `title` as usual. There's nothing to import:

```svelte
<button type="button" class="ip-btn" title="Clear the pad" aria-label="Clear the pad" onclick={clearAll}>…</button>
```

The layouts (`Base.astro`, `Sim.astro`, `Shell.astro`) call `initTooltips()` once, and it takes over every `title`
on the page, including ones added later.

- An **icon-only button** still needs `aria-label` (or text a screen reader can read). The tooltip is for people who
  can see it; the label is the name.
- Use `data-tip="…"` instead of `title` only where a `title` would mean something else to the browser.
- Put `data-no-tip` on an element (or a wrapper) that should keep the browser's own behaviour.
- A `title` on an `<iframe>` names the frame, so it never shows as a tooltip.

## When to use it

- The name of an icon button: "Clear the pad", "Search".
- A keyboard shortcut or a short extra hint: "Search, or do anything (Ctrl+K / ⌘K)".
- **Not** for anything a student must read to use the page. A tooltip is hidden until someone goes looking, and on
  a phone it needs a long press. Put needed words on the page.
- Not for more than a line or two, or for links and buttons inside it. That is a [Popover](popover.md), or a
  `hover-card` when one is built.

## How it behaves

- **Mouse:** it shows after about half a second over the element, and at once when moving from one tooltip to the
  next. The pointer can move onto it without it going. It goes when the pointer leaves.
- **Keyboard:** it shows while the element has keyboard focus (`:focus-visible`), never on a mouse click.
- **Touch:** a long press shows it, and that press doesn't also press the button. It goes by itself after a few
  seconds, or with the next tap. A normal tap works as before.
- Escape hides it. The first Escape only hides the tooltip; the next reaches a dialog or popover behind it.
- It sits above the element, or below when there's no room above, and never off the screen.
- It is in the browser's top layer (the popover API), so it shows over dialogs, sheets and bars, and needs no
  z-index.
- Screen readers get the `title` from the element itself, so the bubble is hidden from them. While the mouse is over
  an element its `title` is parked in `data-tip` (so the browser's own tooltip doesn't show as well) and put back
  when the mouse leaves.
- Its look: the page's ink colour as the background, and its background colour as the text. That reads in every
  palette and mode. It fades in quickly; with reduced motion it just appears.

## Words

Short, plain, no full stop for a name ("Clear the pad"). A hint can be a short sentence. Shortcuts go in brackets at
the end: "(Ctrl+K / ⌘K)".
