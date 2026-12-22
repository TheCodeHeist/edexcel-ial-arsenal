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
