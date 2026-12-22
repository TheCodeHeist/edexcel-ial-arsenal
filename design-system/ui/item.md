# Item

`src/components/ui/item/`. One row of a list: a short code, its text, and a count, with the whole row a link. Used
for the spec points on the topics page and the resources page's practice list.

```svelte
<script lang="ts">import { Item } from '../ui/item';</script>
<Item href={p.n ? topicUrl(p.id) : undefined} lead={p.id} text={p.short} count={p.n}
  noun={(n) => (n === 1 ? 'part' : 'parts')} title={p.text} />
```

- With no `href`, the row is drawn dashed and muted: it is there, but has nothing yet.
- `noun` is read after the count by screen readers.
- `title` holds the full text when `text` is the short form.

A `tp-row` written by hand fails the build.
