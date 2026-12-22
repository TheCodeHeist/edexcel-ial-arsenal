# Icon

`src/components/ui/icon/`. The site's shared line icons: 24-unit drawings, one path each, drawn in the text colour.
Our own set; there is no icon package.

```svelte
<script lang="ts">import { Icon } from '../ui/icon';</script>
<Icon name="sparkle" />                       <!-- 2px round stroke, sized by the place (a button makes it 16px) -->
<Icon name="chevron-down" bare class="pq-caret" />   <!-- the CSS around it draws the stroke -->
<Icon name="check" stroke-width="2.4" />
```

```astro
<Icon name="plus" />   <!-- Icon.astro -->
```

Names: `sparkle` (Kernel), `chevron-left`, `chevron-right`, `chevron-down`, `plus`, `check`, `copy`, `search`.

- An icon used in more than one place goes in `icons.ts` under a plain name. A one-off can stay inline.
- Icons are decoration (`aria-hidden`). The button or link around one says what it does.
- `bare` leaves the stroke to the CSS around it, for places that always styled their icon (the carousel arrows,
  the question list's twisty, the pager's caret).

Drawing a shared icon's path inline again fails the build (the labs' copies are in the baseline).
