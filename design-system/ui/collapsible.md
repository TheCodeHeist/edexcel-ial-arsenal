# Collapsible (and Accordion)

`src/components/ui/collapsible/`. A header that shows or hides what is under it, on the browser's own `<details>`:
it works without JavaScript and with find-in-page.

```svelte
<script lang="ts">import { Collapsible, collapsibleClass } from '../ui/collapsible';</script>
<Collapsible title="Set up your AI as a tutor"><TutorSetup /></Collapsible>
<Collapsible variant="box" bind:open>{#snippet trigger()}<b>WPH11</b> spec points{/snippet} …</Collapsible>

<!-- a <details> that keeps its own markup and scoped styles -->
<details class={collapsibleClass({ variant: 'box', class: 'res-gaps-box' })} bind:open={gapsOpen}>…</details>
```

- `plain`: bold words and a chevron after them that turns when it opens.
- `box`: a bordered card whose header row opens it, the chevron at the far end.
- **Accordion**: give several the same `name`; the browser keeps one of them open (the contribution guide).

The mark scheme's fold (`blocks/question-card`) and the article fold keep their own look. Any other `<details>`
without the class fails the build.
