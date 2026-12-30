# Carousel

`src/components/ui/carousel/`. A sideways row of pills or tabs that may be wider than its space. It never shows a
scrollbar (the owner's rule). The end with more beyond it fades and shows a round arrow. Hover an arrow and the row
glides; click it and it moves a page. The behaviour is `src/lib/ui/jumpCarousel.ts`.

```svelte
<script lang="ts">import { Carousel } from '../ui/carousel';</script>
<Carousel listClass="pa-syms" role="toolbar" aria-label="Insert maths" noun="symbols" keepFocus>
  {#each tools as t}<button …>{t.label}</button>{/each}
</Carousel>
<!-- the row is itself a component: give it the class car-list -->
<Carousel noun="sections" bare><ToggleGroup.Root class="car-list" … /></Carousel>
```

```astro
<Carousel class="tf-track" listClass="tf-list" noun="types">…</Carousel>   <!-- Carousel.astro -->
```

- `noun` names the arrows ("Earlier units", "Later units"). The arrows are skipped by Tab. The row's own items are
  the way through it from the keyboard.
- `keepFocus`: pressing an arrow doesn't take focus from a text box (a row of buttons that type into one).
- `list` binds the row, to centre a picked pill on load.

The question jumper on paper pages uses the same script with its own class names (`q-jump-*`). A `car-track` or
`car-arrow` written by hand fails the build.

## Option rows in simulation labs

Use `newDesignPhoneLab` for actual sideways option rows in simulations. It activates only on phones using the new
design. Elsewhere the track is a pass-through, the arrows don't render visually, and the row keeps the layout
supplied by the caller. Pass existing classes on `listClass`; Carousel never adds a global `.picker` class.
With `bare`, give the child row the `car-list` class as usual.

```svelte
<Carousel newDesignPhoneLab listClass="picker" noun="reactions" role="group" aria-label="Choose a reaction">
  <!-- existing choices -->
</Carousel>
```

Add `optionStrip` when the row is a set of choices (a reaction, a molecule, a machine). Its ends are then a flat 24px
edge as tall as the row, with the arrow in it, on the colour behind the row. A row of tools or actions (Graph Lab's canvas
tools, the launch examples, a star's stages) leaves it out and gets the shared 32px circular arrow. Both sit in a touch
target at least 44px each way. Each arrow overlays its
own scroll edge, centered vertically on the actual list rather than the wrapper margins. It has a solid
theme fill and there is no background fade on these strips. It never reserves a gutter. Show only Later at the start, only Earlier at the end, both when both directions overflow, and
neither when the choices fit. Earlier/later follow the reading direction in LTR and RTL. Preserve rows that
deliberately wrap, and do not convert compact control groups into carousels just to give them arrows.
Actual text choices use compact monospace labels, a 38px minimum height and small rounded corners. The
selected option uses the active palette's accent and contrasting text, while Seg remains neutral. Canvas
and calculator actions, feedback, and themed-family controls retain their own styling.

For a local browser check, start the site with `pnpm dev`. Test an overflowing and a fitting row in a phone
viewport with the new design, then switch to Classic and desktop. Verify the inactive arrow never blocks the
first or last option, the solid arrows work in light and dark without a fade, and earlier/later reverse in RTL.
Ordinary non-lab Carousels still use the standard edge fade.
For optional automation, install Playwright in a scratch project with `pnpm add -D playwright` and
`pnpm exec playwright install chromium`. Playwright is not needed for the app build.
