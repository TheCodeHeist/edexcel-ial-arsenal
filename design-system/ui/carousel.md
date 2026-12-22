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

The new-design phone lab opt-in uses the same round arrows and edge fade as every Carousel. Earlier lab previews
used flat chevrons with a surface-matched fill; that variant is not part of this implementation. Earlier/later
follow the reading direction in LTR and RTL.

For a local browser check, start the site with `pnpm dev`. Test an overflowing and a fitting row in a phone
viewport with the new design, then switch to Classic and desktop. Verify the inactive arrow never blocks the
first or last option, the standard edge fade works in light and dark, and earlier/later reverse in RTL.
For optional automation, install Playwright in a scratch project with `pnpm add -D playwright` and
`pnpm exec playwright install chromium`. Playwright is not needed for the app build.
