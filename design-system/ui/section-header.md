# Section header (block)

`src/components/blocks/section-header/`. The heading at the top of a section, with a line under it saying what's
in it, and buttons or a search box on the right that wrap under on a narrow page.

```astro
<SectionHeader id="units-h" title="Unit map">Every {s.name} unit, and the tools that cover it.</SectionHeader>
<SectionHeader>
  Every checked question from every unit…
  <Fragment slot="title"><span class="d">Q</span>uestion bank</Fragment>     <!-- a heading with markup -->
  <div slot="actions" class="ctas">…</div>
</SectionHeader>
```

```svelte
<SectionHeader title="Every tool" quiet={!q}>{shown.length} tools{#snippet actions()}…{/snippet}</SectionHeader>
```

One markup for Classic and the redesign. The redesign draws a bigger heading. `class="section-h"` or
`class="sec-h"` written by hand fails the build (the Carbon lab's own `sec-h` is left while the labs are on hold).
