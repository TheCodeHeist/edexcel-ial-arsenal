# Page header (block)

`src/components/blocks/page-header/`. The top of a redesign page, under the bar: a back pill or an eyebrow, the big
title, one line saying what the page is for, and sometimes buttons.

```astro
<PageHeader id="bk-h" title="Question bank" back={{ href: `/next/${s.id}/`, label: s.name }}>
  Search every checked {s.name} question, filter by unit, topic or type, and export as printable PDFs.
</PageHeader>
<PageHeader id="nf-h" title="No such page" eyebrow="Error 404">
  It may have moved, or the link has a typo.
  <Fragment slot="actions"><Button variant="primary" size="lg" href="/next/">Home</Button></Fragment>
</PageHeader>
```

- `id` names the heading, and the section is labelled by it.
- The slot is the lede: one plain sentence, not a slogan.
- `actions` holds buttons under the lede. `after` holds anything else that belongs to the header (a status line).

`PageHeader.svelte` is the same block for pages a Svelte app draws: a lab on the redesign's shell uses it, with the
mode tabs in its `after` snippet (`SimHeader.svelte`).

Only the redesign has it; its CSS is loaded from `flat.css`. Paper and topic pages have their own head
(`pq-head`), with facts and actions. `class="pp-head"` written by hand fails the build.
