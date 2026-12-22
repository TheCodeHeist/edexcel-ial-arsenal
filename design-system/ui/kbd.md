# Kbd

`src/components/ui/kbd/`. One key on the keyboard, as a small mono keycap with a firmer bottom edge. A combination
is keys side by side.

```svelte
<script lang="ts">import { Kbd } from '../ui/kbd';</script>
<Kbd>Ctrl</Kbd><Kbd>K</Kbd>
<Kbd size="sm">Esc</Kbd>   <!-- inside a search box or a footer hint -->
```

Astro: `import Kbd from '../components/ui/kbd/Kbd.astro'`.

Used by the keyboard help, the search palette, the equation editor's hint and both accessibility pages. A bare
`<kbd>` fails the build.
