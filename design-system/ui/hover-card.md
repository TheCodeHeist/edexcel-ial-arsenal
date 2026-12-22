# Hover Card

`src/components/ui/hover-card/`. A preview of what a link points to, shown while a mouse rests on it or a keyboard
focuses it. On a paper page, the repeat chips ("WPH11 Jan 2021 · Q8") show the start of that other question and its
marks, so a student can see what the repeat looks like before leaving the paper they're on.

It's a look ahead, never the only way to reach something. The link still goes there, a tap on a touch screen just
follows it (no card), and screen readers get the link's own name: the card is hidden from them, since everything in
it is on the page the link opens.

## Using it

Two ways to give a trigger its card. Either way the trigger carries `data-hover-card`, and the page's script calls
`initHoverCards()` once (it listens on the document, so it covers what a soft page swap brings in too; a second call
does nothing).

**A template inside the trigger**, for a few cards with their own content:

```astro
---
import HoverCard from '../ui/hover-card/HoverCard.astro';
---
<a href="/papers/physics/wph11_2021_01/#q8" data-hover-card>
  WPH11 Jan 2021 · Q8
  <HoverCard><p>…</p></HoverCard>
</a>
<script>
  import { initHoverCards } from '../ui/hover-card';
  initHoverCards();
</script>
```

`HoverCard.astro` writes a `<template>`: nothing inside it shows, loads (pictures wait) or is read out until the card
opens.

**A renderer by name**, for many triggers that share one layout (the repeat chips: dozens per page, across thousands
of pages, where a template each would add megabytes). The trigger carries a few data attributes, and one function
builds the card when it opens:

```ts
import { initHoverCards, registerHoverCard } from '../ui/hover-card';
registerHoverCard('repeat', (el) => buildFrom(el.dataset.peek));   // for data-hover-card="repeat"
initHoverCards();
```

## How it behaves

- It opens when the pointer has rested on the trigger for 500ms. Once one is open, moving to the next trigger shows
  that card straight away.
- It stays while the pointer moves from the trigger onto the card, and goes 200ms after leaving both.
- Keyboard: it opens when Tab reaches the trigger, and goes on blur or Escape. The first Escape closes only the card.
- A press anywhere, a scroll or a page swap closes it.
- Never on touch: a tap is a tap.
- One card at a time, in the browser's top layer (the popover API), below the trigger, or above it if there's no
  room below. It fades in from the trigger's side.

## How it looks

A card from the overlay tokens (`--r-lg`, squircle where supported), 400px wide at most. The primitive styles only
the frame: what goes inside belongs to the feature (the repeat card's styles are `.rp-*` in `papers.css`).

## Don't

- Don't put the only copy of something in a card. Phones never see it, and neither do screen readers.
- Don't put buttons or links inside it: it closes on a press and it isn't reachable by keyboard.
- Don't give the trigger a `title` as well. The tooltip and the card would both show.
